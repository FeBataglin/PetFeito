import { check, json, text } from './shared';
import { confirmRegistration } from './mail';

export async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  const buffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buffer), (n) => n.toString(16).padStart(2, '0')).join('');
}

export function emailAddress(value) {
  const email = text(value, 200).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'Informe um e-mail válido.');
  return email;
}

export function passwordDigest(password) {
  check(
    typeof password === 'string' && password.length >= 8 && password.length <= 200,
    'Use de 8 a 200 caracteres na senha.',
  );
  return digest(password);
}

export function contact(body) {
  let phone = text(body.whatsapp, 25).replace(/\D/g, '');
  if (phone.length <= 11) phone = '55' + phone;
  check(/^55[1-9]\d{9,10}$/.test(phone), 'Informe um WhatsApp com DDD.');
  return phone;
}

function sessionName(slug, url) {
  return (url.searchParams.get('portal') === 'tutor' ? 'pft_' : 'pf_') + slug;
}

function cookie({ slug, url }, value, age) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  const lifetime = age === undefined ? '' : `; Max-Age=${age}`;
  return `${sessionName(slug, url)}=${value}; HttpOnly; Path=/; SameSite=Lax${lifetime}${secure}`;
}

export async function session({ request, slug, sql, url }) {
  const token = (request.headers.get('Cookie') || '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(sessionName(slug, url) + '='))
    ?.split('=')[1];
  if (!token) return {};
  const hash = await digest(token);
  const [user] = await sql`SELECT u.id,u.nome,u.email,u.whatsapp,u.perfil,u.avisos,u.promocoes,
    (l.responsavel_email=u.email AND u.perfil='admin') AS responsavel
    FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id JOIN lojas l ON l.slug=u.loja
    WHERE s.hash=${hash} AND s.expira>now() AND u.loja=${slug} AND u.ativo AND NOT l.suspensa
      AND u.perfil=${url.searchParams.get('portal') === 'tutor' ? 'tutor' : 'admin'}`;
  return { user, hash };
}

export async function joinShop(ctx, email, password, googleSub = null) {
  const { sql, body, slug, url } = ctx;
  const invite = body.convite ? await digest(text(body.convite, 150)) : null;
  check(
    (url.searchParams.get('portal') === 'tutor') === !invite,
    'Use o endereço do seu perfil.',
    403,
  );
  const [member] = await sql`SELECT cadastrar_vinculo(
    ${slug},${email},${text(body.nome)},${contact(body)},${password},${googleSub},
    ${invite},${body.avisos === true},${body.promocoes === true}) AS id,
    (SELECT nome FROM lojas WHERE slug=${slug}) AS loja_nome`;
  const response = await startSession(ctx, member);
  confirmRegistration(ctx, email, invite ? 'admin' : 'tutor', member.loja_nome);
  return response;
}

export async function authenticate(ctx) {
  const { sql, body, slug, action, url } = ctx;
  const email = emailAddress(body.email);
  const password = await passwordDigest(body.senha);
  if (action === 'cadastro') return joinShop(ctx, email, password);
  const [user] = await sql`SELECT u.id FROM usuarios u JOIN identidades i ON i.email=u.email
    WHERE u.loja=${slug} AND u.email=${email} AND u.ativo
    AND u.perfil=${url.searchParams.get('portal') === 'tutor' ? 'tutor' : 'admin'}
    AND i.senha_hash=crypt(${password},i.senha_hash)`;
  check(user, 'Confira seu e-mail, senha e o acesso escolhido.', 401);
  return startSession(ctx, user);
}

export async function startSession(ctx, user) {
  const { sql, body } = ctx;
  const persistent = body.permanecerConectado === true;
  const seconds = (persistent ? 30 : 7) * 86400;
  const token = crypto.randomUUID() + crypto.randomUUID();
  const [created] =
    await sql`WITH antigas AS (DELETE FROM sessoes WHERE usuario_id=${user.id} AND expira<=now())
    INSERT INTO sessoes (hash,usuario_id,expira)
    SELECT ${await digest(token)},u.id,now()+${seconds}::integer*interval '1 second'
    FROM usuarios u JOIN lojas l ON u.loja=l.slug
    WHERE u.id=${user.id} AND u.ativo AND NOT l.suspensa RETURNING expira`;
  check(created, 'Acesso indisponível.', 403);
  return json({ ok: true }, cookie(ctx, token, persistent ? seconds : undefined));
}

export async function logout(ctx, hash) {
  if (hash) await ctx.sql`DELETE FROM sessoes WHERE hash=${hash}`;
  if (ctx.user?.perfil === 'tutor' && typeof ctx.body.endpoint === 'string') {
    await ctx.sql`DELETE FROM notificacoes_destinos
      WHERE loja=${ctx.slug} AND usuario_id=${ctx.user.id} AND endpoint=${ctx.body.endpoint}`;
  }
  return json({ ok: true }, cookie(ctx, '', 0));
}
