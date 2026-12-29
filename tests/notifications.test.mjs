import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { buildSync } from 'esbuild';
import { notifyAgenda } from '../worker/notifications.mjs';
import { publicKey, sendPush, validEndpoint } from '../worker/push.mjs';

const env = {
  VAPID_SUBJECT: 'https://petfeito.example',
  APP_URL: 'https://petfeito.example',
  RESEND_API_KEY: 'local',
  EMAIL_FROM: 'demo@example.invalid',
};
const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
]);
env.VAPID_PRIVATE_KEY = JSON.stringify(await crypto.subtle.exportKey('jwk', key.privateKey));
const browser = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
  'deriveBits',
]);
const device = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test',
  p256dh: Buffer.from(await crypto.subtle.exportKey('raw', browser.publicKey)).toString(
    'base64url',
  ),
  auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url'),
};
test('Web Push restringe destinos e prepara a mensagem sem expor a chave privada', async () => {
  for (const url of [
    'https://127.0.0.1/a',
    'https://fcm.googleapis.com.invalid/x',
    'http://fcm.googleapis.com/a',
    'https://web.push.apple.com:999/x',
  ])
    assert.equal(validEndpoint(url), false);
  for (const url of [
    device.endpoint,
    'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/Q',
    'https://abc.notify.windows.com/w',
  ])
    assert.equal(validEndpoint(url), true);
  const raw = await crypto.subtle.exportKey('raw', key.publicKey);
  assert.equal(publicKey(env), Buffer.from(raw).toString('base64url'));
  const status = await sendPush(
    env,
    device,
    { title: 'Agenda', body: 'Pipoca' },
    60,
    async (url, options) => {
      assert.equal(url, device.endpoint);
      assert.equal(options.redirect, 'manual');
      assert.equal(new Headers(options.headers).get('ttl'), '60');
      assert.ok(!JSON.stringify(options.headers).includes(JSON.parse(env.VAPID_PRIVATE_KEY).d));
      assert.ok(!Buffer.from(options.body).includes('Pipoca'));
      return new Response(null, { status: 201 });
    },
  );
  assert.equal(status, 201);
});

test('O Worker envia o push sem seguir redirecionamentos do provedor', async () => {
  const { Miniflare, convertV4MiniflareOptions } = await import('miniflare');
  const script = buildSync({
    stdin: {
      contents: `import { sendPush } from './worker/push.mjs';
        export default {
          async fetch(request, env) {
            const status = await sendPush(env, await request.json(), {title:'Teste'}, 60);
            return Response.json({ status });
          }
        };`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    write: false,
  }).outputFiles[0].text;
  const calls = [];
  const runtime = new Miniflare(
    await convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'push-test',
          modules: [{ type: 'ESModule', path: 'push-test.mjs', contents: script }],
          compatibilityDate: '2026-04-01',
          bindings: env,
          outboundService(request) {
            calls.push([request.method, request.url]);
            return Response.redirect('https://example.invalid/blocked', 307);
          },
        },
      ],
    }),
  );
  try {
    const result = await runtime.dispatchFetch('http://localhost/', {
      method: 'POST',
      body: JSON.stringify(device),
    });
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { status: 307 });
    assert.deepEqual(calls, [['POST', device.endpoint]]);
  } finally {
    await runtime.dispose();
  }
});

test(
  'Envios por tutor e dispositivo com horários, expiração, cancelamento e concorrência',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const sql = neon(process.env.TEST_DATABASE_URL);
    const schema = 'pf_push_' + crypto.randomUUID().replaceAll('-', '');
    const run = async (...queries) =>
      (await sql.transaction([sql.query('SET LOCAL search_path TO ' + schema), ...queries])).slice(
        1,
      );
    const db = async (strings, ...params) => (await run(sql(strings, ...params)))[0];
    const code = buildSync({
      entryPoints: ['server/notifications.js'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      write: false,
    }).outputFiles[0].text;
    const mod = { exports: {} };
    let tests = 0;
    Function(
      'module',
      'exports',
      'fetch',
      code,
    )(mod, mod.exports, async () => {
      tests++;
      return new Response(null, { status: 201 });
    });
    const tutor = crypto.randomUUID(),
      other = crypto.randomUUID();
    const api = async (body, id = tutor, slug = 'pitanga') =>
      (
        await mod.exports.notifications({ env, sql: db, slug, body, user: { perfil: 'tutor', id } })
      ).json();
    const migration = readFileSync('db/013_notificacoes.sql', 'utf8')
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s && !['BEGIN', 'COMMIT'].includes(s));
    await sql.query('CREATE SCHEMA ' + schema);
    try {
      await run(
        sql`CREATE TABLE usuarios(loja text,id uuid,perfil text default 'tutor',ativo boolean default true,email text default 'tutor@example.org',unique(loja,id))`,
        sql`CREATE TABLE lojas(slug text,nome text,suspensa boolean default false)`,
        sql`CREATE TABLE pets(loja text,id int,tutor_id uuid,ativo boolean default true)`,
        sql`CREATE TABLE agendamentos(loja text,id int,pet_id int,estado text,inicio timestamptz default now()+interval '3 hours')`,
        sql`CREATE TABLE mensagens(id uuid primary key default gen_random_uuid(),loja text default 'pitanga',usuario_id uuid,agendamento_id int,tipo text,momento text,texto text default 'Banho',enviar_em timestamptz default now(),expira_em timestamptz default now()+interval '15 minutes')`,
        ...migration.map((q) => sql.query(q)),
        sql`INSERT INTO lojas VALUES ('pitanga','Clube Pitanga'),('outra','Outra')`,
        sql`INSERT INTO usuarios(loja,id) VALUES ('pitanga',${tutor}),('outra',${other})`,
        sql`INSERT INTO pets VALUES('pitanga',1,${tutor})`,
        sql`INSERT INTO agendamentos VALUES('pitanga',1,1,'confirmado'),('pitanga',2,1,'cancelado')`,
        sql`INSERT INTO mensagens(usuario_id,agendamento_id,tipo) VALUES (${tutor},1,'confirmacao')`,
      );
      const endpoint = device.endpoint;
      assert.equal((await api({ acao: 'ativar', endpoint, keys: device })).ativo, true);
      assert.equal((await api({ acao: 'consultar', endpoint }, other, 'outra')).ativo, false);
      assert.equal((await api({ acao: 'email', ativo: true })).email, true);
      await assert.rejects(api({ acao: 'testar', endpoint }, other, 'outra'));
      assert.ok((await api({ acao: 'testar', endpoint })).aceito);
      await assert.rejects(api({ acao: 'testar', endpoint }));
      assert.equal(tests, 1);
      const [booking] =
        await db`INSERT INTO mensagens(usuario_id,agendamento_id,tipo,momento) VALUES
     (${tutor},1,'confirmacao',''),(${tutor},1,'lembrete','3h'),(${tutor},1,'lembrete','vespera'),
     (${tutor},2,'confirmacao',''),(${tutor},NULL,'confirmacao','') RETURNING id`;
      await db`INSERT INTO mensagens(usuario_id,agendamento_id,tipo,momento,enviar_em) VALUES (${tutor},1,'lembrete','3h',now()+interval '1 hour')`;
      const pushes = [],
        emails = [];
      const dispatch = (id = null) =>
        notifyAgenda(
          env,
          id,
          db,
          async (_env, _row, payload) => {
            pushes.push(payload);
            return 201;
          },
          async (_env, email) => {
            emails.push(email);
          },
        );
      await Promise.all([dispatch(booking.id), dispatch()]);
      await dispatch();
      assert.deepEqual(
        pushes.map((p) => p.title).sort(),
        ['Agendamento confirmado', 'Lembrete de agendamento', 'Lembrete para amanhã']
          .map((title) => 'Clube Pitanga · ' + title)
          .sort(),
      );
      assert.equal(emails.length, 3);
      assert.equal((await api({ acao: 'email', ativo: false })).email, false);
      await db`INSERT INTO mensagens(usuario_id,agendamento_id,tipo) VALUES (${tutor},1,'confirmacao')`;
      await notifyAgenda(
        env,
        null,
        db,
        async () => 410,
        async () => assert.fail(),
      );
      assert.equal((await api({ acao: 'consultar', endpoint })).ativo, false);
    } finally {
      await sql.query('DROP SCHEMA ' + schema + ' CASCADE');
    }
  },
);
