export function mailOrigin(env) {
  if (!env?.RESEND_API_KEY || !env.EMAIL_FROM || !URL.canParse(env.APP_URL)) return null;
  const url = new URL(env.APP_URL);
  if (
    url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
  )
    return url.origin;
  return null;
}

export async function send(env, email, subject, text, html, idempotencyKey) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    // O Worker não deve encaminhar a chave a outro destino. O teste de status rejeita respostas 3xx.
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject, text, html }),
  });
  if (!response.ok) {
    // O corpo do erro pode conter o destinatário. Registre só o status e o tipo.
    const detail = await response.json().catch(() => null);
    const type = /^[a-z_]{2,50}$/.test(detail?.name ?? '') ? detail.name : 'erro';
    throw new Error('Falha de entrega', { cause: { status: response.status, type } });
  }
}

export function confirmRegistration(ctx, email, profile, shopName) {
  const { env, slug } = ctx;
  const origin = mailOrigin(env);
  if (!origin || /[,;<>\s]/.test(email)) return;

  const master = profile === 'master';
  const admin = profile === 'admin';
  const link = origin + (master ? '/master' : '/' + slug + (admin ? '/admin' : ''));
  const message = master
    ? 'Seu painel de proprietário do PetFeito está ativo. Você já pode cadastrar e acompanhar suas lojas.'
    : admin
      ? `Seu acesso de administrador em ${shopName} está ativo. Você já pode gerenciar a agenda e a equipe da loja.`
      : `Seu cadastro em ${shopName} foi concluído. Você já pode cadastrar seus pets, agendar serviços e acompanhar os boletins.`;
  const subject = 'PetFeito · Cadastro confirmado';
  const footer =
    'Se você não reconhece este cadastro, entre em contato com ' +
    (master ? 'o suporte do PetFeito.' : 'a loja.');
  const text = `${message}\n\nAcessar o PetFeito\n${link}\n\n${footer}`;
  const safeMessage = message
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  const html = `<div lang="pt-BR" style="max-width:480px;margin:24px auto;padding:28px;border:1px solid #d7e7e2;border-radius:18px;font:16px/1.55 Arial,sans-serif;color:#173b36">
    <strong style="font-size:20px;color:#14584c">PetFeito</strong>
    <h1 style="font-size:24px;margin:24px 0 8px">Cadastro confirmado</h1>
    <p style="margin:0 0 24px">${safeMessage}</p>
    <a href="${link}" style="display:inline-block;padding:12px 20px;background:#14584c;color:white;text-decoration:none;border-radius:10px;font-weight:bold">Acessar o PetFeito</a>
    <p style="margin:28px 0 0;font-size:13px;color:#526862">${footer}</p>
  </div>`;

  ctx.waitUntil(
    send(env, email, subject, text, html).catch((error) => {
      console.error('Confirmação de cadastro · Resend', error.cause?.status ?? 'falha de envio');
    }),
  );
}
