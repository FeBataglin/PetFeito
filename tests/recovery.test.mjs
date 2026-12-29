import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { buildSync } from 'esbuild';

// A API roda contra um esquema descartável, com o transporte de e-mail substituído.
test('Recuperação de senha dos três perfis', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const sql = neon(process.env.TEST_DATABASE_URL);
  const schema = 'pf_test_' + crypto.randomUUID().replaceAll('-', '');
  const run = async (statements) =>
    (
      await sql.transaction([
        sql.query('SET LOCAL search_path TO ' + schema + ',public'),
        ...statements,
      ])
    ).slice(1);
  const db = (strings, ...args) => {
    const statement = sql(strings, ...args);
    return new Proxy(statement, {
      get(target, key, receiver) {
        if (key === 'then') return (yes, no) => run([target]).then((a) => yes(a[0]), no);
        return Reflect.get(target, key, receiver);
      },
    });
  };
  db.transaction = run;
  const code = buildSync({
    entryPoints: ['functions/api/[action].js'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    external: ['@neondatabase/serverless'],
  }).outputFiles[0].text;
  const m = { exports: {} },
    outbox = [];
  const transport = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    outbox.push(JSON.parse(options.body));
    return new Response('{}');
  };
  const load = (name) => {
    assert.equal(name, '@neondatabase/serverless');
    return { neon: () => db };
  };
  Function('module', 'exports', 'require', 'fetch', code)(m, m.exports, load, transport);
  const origin = 'http://localhost:8788';
  const env = {
    DATABASE_URL: 'mock',
    RESEND_API_KEY: 'mock',
    EMAIL_FROM: 'test@example.invalid',
    APP_URL: origin,
  };
  let ip = 'local-1';
  async function api(action, body, loja = 'petfeito') {
    const jobs = [];
    const request = new Request(
      origin +
        '/api/' +
        action +
        '?loja=' +
        loja +
        (body.perfil === 'tutor' ? '&portal=tutor' : ''),
      {
        method: 'POST',
        headers: { origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify(body),
      },
    );
    const response = await m.exports.onRequest({
      request,
      env,
      waitUntil: (p) => jobs.push(p),
      params: { action },
    });
    await Promise.all(jobs);
    return { status: response.status, body: await response.json() };
  }
  const email = 'teste@example.invalid';
  const start = (perfil, e = email, loja) => api('recuperar-senha', { email: e, perfil }, loja);
  const finish = (perfil, token, senha, loja) =>
    api('redefinir-senha', { token, senha, perfil }, loja);
  const migration = fs
    .readFileSync('db/012_recuperacao_senha.sql', 'utf8')
    .replace(/--[^\n]*/g, '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s && s !== 'BEGIN' && s !== 'COMMIT');
  await sql.query('CREATE SCHEMA ' + schema);
  try {
    await run([
      sql`CREATE TABLE lojas(slug text PRIMARY KEY,suspensa boolean DEFAULT false)`,
      sql`CREATE TABLE usuarios(id uuid DEFAULT gen_random_uuid(),loja text,email text,perfil text,ativo boolean DEFAULT true,UNIQUE(loja,id))`,
      sql`CREATE TABLE identidades(email text PRIMARY KEY,senha_hash text)`,
      sql`CREATE TABLE plataforma(unica boolean DEFAULT true,email text,senha_hash text)`,
      sql`CREATE TABLE sessoes_master(hash text,expira timestamptz)`,
      sql`CREATE TABLE sessoes(hash text,usuario_id uuid,expira timestamptz)`,
      ...migration.map((q) => sql.query(q)),
      sql`INSERT INTO lojas(slug) VALUES ('petfeito'),('outra')`,
      sql`INSERT INTO usuarios(loja,email,perfil) VALUES ('petfeito',${email},'admin'),('outra',${email},'tutor'),('outra','google@example.invalid','tutor')`,
      sql`INSERT INTO identidades(email,senha_hash) VALUES(${email},'teste'),('google@example.invalid',null)`,
      sql`INSERT INTO plataforma(email,senha_hash) VALUES(${email},'teste')`,
      sql`INSERT INTO sessoes(usuario_id) SELECT id FROM usuarios`,
      sql`INSERT INTO sessoes_master(hash) VALUES('anterior')`,
    ]);
    assert.equal((await db`select current_schema() AS nome`)[0].nome, schema);
    const generic = await start('tutor', 'ausente@example.invalid');
    assert.deepEqual(generic, { status: 200, body: { ok: true } });
    assert.deepEqual(await start('tutor'), generic);
    assert.deepEqual(await start('tutor', 'google@example.invalid', 'outra'), generic);
    assert.equal(outbox.length, 0);
    const link = () => new URL(outbox.at(-1).text.split('\n')[2]);
    const token = () => link().hash.slice('#redefinir='.length);
    const resetPassword = () => crypto.randomUUID();
    const masterPassword = resetPassword();
    const sharedPassword = resetPassword();
    assert.deepEqual(await start('master'), generic);
    assert.equal(outbox.length, 1);
    const first = token();
    assert.equal(link().pathname, '/master');
    assert.equal(link().origin, origin);
    await start('master');
    assert.equal(outbox.length, 1);
    await start('admin');
    assert.equal(outbox.length, 2);
    assert.equal(link().pathname, '/petfeito/admin');
    const second = token();
    assert.equal((await finish('tutor', second, sharedPassword, 'outra')).status, 400);
    assert.equal((await finish('admin', second, sharedPassword, 'outra')).status, 400);
    assert.equal((await finish('master', second, masterPassword)).status, 400);
    assert.equal((await finish('master', first, 'curta')).status, 400);
    assert.equal((await finish('master', first, masterPassword)).status, 200);
    assert.equal((await db`SELECT * FROM sessoes_master`).length, 0);
    assert.equal((await db`SELECT * FROM sessoes`).length, 3);
    const attempts = await Promise.all([
      finish('admin', second, sharedPassword),
      finish('admin', second, sharedPassword),
    ]);
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
    assert.equal((await db`SELECT * FROM sessoes`).length, 1);
    assert.equal((await api('master', { op: 'entrar', email, senha: masterPassword })).status, 200);
    assert.equal(
      (await api('entrar', { email, senha: sharedPassword, perfil: 'admin' })).status,
      200,
    );
    assert.equal(
      (await api('entrar', { email, senha: sharedPassword, perfil: 'tutor' }, 'outra')).status,
      200,
    );
    ip = 'local-2';
    await start('tutor', email, 'outra');
    assert.equal(link().pathname, '/outra');
    const expired = token();
    await db`UPDATE recuperacoes_senha SET expira=now()-interval '1 minute'`;
    assert.equal((await finish('tutor', expired, sharedPassword, 'outra')).status, 400);
    await start('tutor', email, 'outra');
    const current = token();
    await db`UPDATE lojas SET suspensa=true WHERE slug='outra'`;
    assert.equal((await finish('tutor', current, sharedPassword, 'outra')).status, 400);
    await db`UPDATE lojas SET suspensa=false WHERE slug='outra'`;
    assert.equal((await finish('tutor', current, resetPassword(), 'outra')).status, 200);
    assert.equal((await db`SELECT * FROM sessoes_master`).length, 1);
    await db`UPDATE limites_recuperacao SET tentativas=12`;
    const size = outbox.length;
    await start('admin');
    assert.equal(outbox.length, size);
  } finally {
    await sql.query('DROP SCHEMA ' + schema + ' CASCADE');
  }
});
