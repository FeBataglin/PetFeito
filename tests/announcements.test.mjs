import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { buildSync } from 'esbuild';
import { channels, dispatchAnnouncements } from '../worker/announcements.mjs';

const env = {
  APP_URL: 'https://site.example',
  RESEND_API_KEY: 'mock',
  EMAIL_FROM: 'PetFeito <avisos@site.example>',
  VAPID_SUBJECT: 'https://site.example',
  VAPID_PRIVATE_KEY: 'mock',
};
const sandbox = { ...env, EMAIL_FROM: 'PetFeito <onboarding@resend.dev>' };
test('O remetente de teste bloqueia cópias por e-mail sem afetar o push', () => {
  assert.deepEqual(channels(sandbox), { push: true, email: false });
  assert.deepEqual(channels(env), { push: true, email: true });
  assert.deepEqual(channels({}), { push: false, email: false });
});
test(
  'Comunicados isolam lojas, respeitam consentimento e não criam envios pelo WhatsApp',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const sql = neon(process.env.TEST_DATABASE_URL);
    const schema = 'pf_com_' + crypto.randomUUID().replaceAll('-', '');
    const run = async (queries) =>
      (await sql.transaction([sql.query('SET LOCAL search_path TO ' + schema), ...queries])).slice(
        1,
      );
    const db = (strings, ...params) => {
      const query = sql(strings, ...params);
      return new Proxy(query, {
        get(target, key, receiver) {
          if (key === 'then') return (yes, no) => run([target]).then((a) => yes(a[0]), no);
          return Reflect.get(target, key, receiver);
        },
      });
    };
    db.transaction = run;
    const src = buildSync({
      stdin: {
        contents:
          "export {broadcast} from './server/announcements';export {list} from './server/lists';",
        resolveDir: process.cwd(),
      },
      bundle: true,
      platform: 'node',
      format: 'cjs',
      write: false,
    }).outputFiles[0].text;
    const mod = { exports: {} };
    const network = [];
    Function(
      'module',
      'exports',
      'fetch',
      src,
    )(mod, mod.exports, async (url) => {
      network.push(url);
      return new Response(null, { status: 201 });
    });
    const admin = { perfil: 'admin', id: crypto.randomUUID() };
    const ana = crypto.randomUUID(),
      bia = crypto.randomUUID(),
      outside = crypto.randomUUID();
    const queue = [];
    const publish = async (body, user = admin, config = env) =>
      (
        await mod.exports.broadcast({
          sql: db,
          slug: 'pitanga',
          user,
          env: config,
          body: { texto: 'Férias', tipo: 'aviso', todos: true, ...body },
          waitUntil: (job) => queue.push(job),
        })
      ).json();
    const inbox = async (user = admin) =>
      (
        await mod.exports.list({
          sql: db,
          slug: 'pitanga',
          user,
          url: new URL('https://site.example/api/lista?tipo=mensagens&busca=ferias'),
        })
      ).json();
    const migration = readFileSync('db/014_comunicados.sql', 'utf8')
      .split(';')
      .map((x) => x.trim())
      .filter((x) => x && !['BEGIN', 'COMMIT'].includes(x));
    await sql.query('CREATE SCHEMA ' + schema);
    try {
      await run([
        sql`CREATE TABLE lojas(slug text,nome text,suspensa boolean default false)`,
        sql`CREATE TABLE usuarios(loja text,id uuid,nome text,email text,avisos boolean,promocoes boolean,ativo boolean default true,perfil text default 'tutor')`,
        sql`CREATE TABLE notificacoes_destinos(id uuid primary key default gen_random_uuid(),loja text,usuario_id uuid,endpoint text,p256dh text,auth text)`,
        sql`CREATE TABLE mensagens(id uuid primary key default gen_random_uuid(),loja text,usuario_id uuid,tipo text,texto text,estado text check(estado='pendente'),criado_em timestamptz default now())`,
        ...migration.map((q) => sql.query(q)),
        sql`INSERT INTO lojas VALUES ('pitanga','Clube Pitanga'),('outra','Outra')`,
        sql`INSERT INTO usuarios VALUES ('pitanga',${ana},'Ana','ana@example.org',true,false),('pitanga',${bia},'Bia','bia@example.org',false,true),('outra',${outside},'Outra','outra@example.org',true,true)`,
        sql`INSERT INTO mensagens(loja,usuario_id,tipo,texto,estado) VALUES ('pitanga',${ana},'confirmacao','Férias','pendente')`,
        sql`INSERT INTO notificacoes_destinos(loja,usuario_id,endpoint) VALUES ('pitanga',${ana},'https://fcm.googleapis.com/fcm/send/test'), ('outra',${outside},'https://fcm.googleapis.com/fcm/send/demo')`,
      ]);
      const tutor = { perfil: 'tutor', id: ana };
      await assert.rejects(publish({}, tutor), (e) => e.status === 403);
      await assert.rejects(publish({ email: true }, admin, sandbox), (e) => e.status === 409);
      await assert.rejects(publish({ todos: false, ids: [outside, bia] }));
      assert.deepEqual(await publish({ todos: false, ids: [ana, bia, outside] }), {
        quantidade: 1,
        push: 0,
        email: 0,
      });
      assert.equal(queue.length, 0);
      assert.equal((await inbox(tutor)).total, 1);
      assert.equal((await inbox({ ...tutor, id: bia })).total, 0);
      // Adia o processamento imediato para testar o cron concorrente e a revogação.
      const jobs = [];
      const deferred = (strings, ...values) =>
        strings.join('').includes('WITH lote AS') ? Promise.resolve([]) : db(strings, ...values);
      const copies = async (tipo) =>
        (
          await mod.exports.broadcast({
            user: admin,
            slug: 'pitanga',
            env,
            sql: deferred,
            body: { tipo, todos: true, texto: 'Férias', push: true, email: true },
            waitUntil: (job) => jobs.push(job),
          })
        ).json();
      assert.deepEqual(await copies('aviso'), { quantidade: 1, push: 1, email: 1 });
      assert.deepEqual(await copies('promocao'), { quantidade: 1, push: 0, email: 1 });
      await Promise.all(jobs);
      await db`UPDATE usuarios SET promocoes=false WHERE id=${bia}`;
      const sent = [];
      const flush = () =>
        dispatchAnnouncements(
          env,
          null,
          db,
          async (_env, row, payload) => {
            sent.push(payload.url);
            return 201;
          },
          async (_env, to, _subject, _body, _html, key) => {
            assert.ok(key.startsWith('comunicado-'));
            sent.push(to);
          },
        );
      await Promise.all([flush(), flush()]);
      await flush();
      assert.deepEqual(sent.sort(), ['/pitanga#comunicados', 'ana@example.org']);
      const adminList = await inbox();
      assert.equal(adminList.total, 3);
      assert.deepEqual(adminList.items.find((m) => m.entregas?.push)?.entregas, {
        push: 'aceita',
        email: 'aceita',
      });
      assert.equal(adminList.items.find((m) => m.tipo === 'promocao').entregas.email, 'ignorada');
      assert.ok((await inbox(tutor)).items.every((m) => !('entregas' in m)));
      assert.equal(
        (
          await db`SELECT * FROM mensagens WHERE tipo IN ('aviso','promocao') AND estado<>'publicada'`
        ).length,
        0,
      );
      assert.deepEqual(network, []);
    } finally {
      await sql.query('DROP SCHEMA ' + schema + ' CASCADE');
    }
  },
);
