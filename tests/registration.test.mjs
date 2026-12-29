import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const bundle = buildSync({
  stdin: {
    contents:
      "export { authenticate } from './server/auth'; export { signInVerified } from './server/google'; export { master } from './server/platform';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
}).outputFiles[0].text;

const email = 'pessoa@example.invalid';
const google = { sub: 'abc', email, nome: 'Ana' };
function setup({ status = 200, account, denied = false } = {}) {
  const m = { exports: {} },
    outbox = [],
    jobs = [],
    logs = [];
  const fetch = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.redirect, 'manual');
    outbox.push(JSON.parse(options.body));
    return Response.json({ message: email }, { status });
  };
  Function(
    'module',
    'exports',
    'fetch',
    'console',
    bundle,
  )(m, m.exports, fetch, { error: (...args) => logs.push(args) });
  const ctx = {
    env: {
      APP_URL: 'https://petfeito.example',
      RESEND_API_KEY: 'mock',
      EMAIL_FROM: 'test@example.invalid',
    },
    slug: 'clube',
    url: new URL('https://petfeito.example/api/cadastro?portal=tutor'),
    action: 'cadastro',
    body: { nome: 'Ana', email, whatsapp: '11999999999', senha: 'teste-local' },
    waitUntil: (job) => jobs.push(job),
    sql(parts) {
      const query = parts.join('?');
      if (query.includes('FROM identidades i LEFT JOIN')) return account ? [account] : [];
      if (query.includes('cadastrar_vinculo')) {
        if (denied) throw new Error('cadastro recusado');
        return [{ id: '1', loja_nome: 'Banho & Tosa <teste>' }];
      }
      return [{ id: '1' }];
    },
  };
  return { ...m.exports, ctx, outbox, jobs, logs };
}

for (const role of ['tutor', 'admin', 'master']) {
  test('Confirma cadastro de ' + role + ' uma vez e preserva o login', async () => {
    const { ctx, authenticate, master, outbox, jobs } = setup();
    if (role === 'admin') {
      ctx.url.searchParams.delete('portal');
      ctx.body.convite = 'convite-secreto';
    }
    if (role === 'master') Object.assign(ctx.body, { op: 'entrar', ativacao: 'ativacao-secreta' });
    const login = role === 'master' ? master : authenticate;
    assert.equal((await login(ctx)).status, 200);
    delete ctx.body.ativacao;
    delete ctx.body.convite;
    ctx.action = 'entrar';
    assert.equal((await login(ctx)).status, 200);
    await Promise.all(jobs);
    assert.equal(outbox.length, 1);
    const [mail] = outbox;
    assert.deepEqual(mail.to, [email]);
    assert.match(mail.subject, /Cadastro confirmado/);
    const path = { tutor: '/clube', admin: '/clube/admin', master: '/master' }[role];
    assert.ok(mail.html.includes('href="https://petfeito.example' + path + '"'));
    assert.ok(mail.text.includes('https://petfeito.example' + path + '\n'));
    assert.doesNotMatch(JSON.stringify(mail), /teste-local|convite-secreto|ativacao-secreta/);
    if (role !== 'master') assert.match(mail.html, /Banho &amp; Tosa &lt;teste&gt;/);
  });
}

test('Google só envia depois de completar o cadastro', async () => {
  const { ctx, signInVerified, outbox, jobs } = setup();
  delete ctx.body.senha;
  delete ctx.body.whatsapp;
  const response = await signInVerified(ctx, google);
  assert.equal((await response.json()).step, 'signup');
  assert.equal(jobs.length, 0);
  ctx.body.whatsapp = '11999999999';
  await signInVerified(ctx, google);
  await Promise.all(jobs);
  assert.equal(outbox.length, 1);
  assert.deepEqual(outbox[0].to, [email]);

  const existing = setup({
    account: { id: '1', ativo: true, perfil: 'tutor', google_sub: google.sub },
  });
  await existing.signInVerified(existing.ctx, google);
  assert.equal(existing.jobs.length, 0);
});

test('Cadastro recusado ou envio sem configuração não dispara e-mail', async () => {
  const denied = setup({ denied: true });
  await assert.rejects(denied.authenticate(denied.ctx), /cadastro recusado/);
  assert.equal(denied.outbox.length, 0);
  const offline = setup();
  offline.ctx.env = {};
  assert.equal((await offline.authenticate(offline.ctx)).status, 200);
  assert.equal(offline.outbox.length, 0);
});

test('Falha do Resend preserva a sessão e não expõe o e-mail nos logs', async () => {
  const { ctx, authenticate, jobs, logs, outbox } = setup({ status: 403 });
  const response = await authenticate(ctx);
  assert.ok(response.headers.get('set-cookie'));
  await Promise.all(jobs);
  assert.equal(outbox.length, 1);
  assert.deepEqual(logs, [['Confirmação de cadastro · Resend', 403]]);
});
