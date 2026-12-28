import { check, json, text, uuid, adminOnly } from './shared';
import { contact, digest, emailAddress } from './auth';

export function recipient(body) {
  return { nome: text(body.responsavel), email: emailAddress(body.email), whatsapp: contact(body) };
}

async function deliver(ctx, person, slug, token, hash) {
  const { env, url } = ctx;
  const origin = new URL(env.APP_URL || url.origin);
  if (origin.hostname === '127.0.0.1') origin.hostname = 'localhost';
  const link = new URL('/' + slug + '/admin#convite=' + token, origin).href;
  const result = { link, entrega: 'manual' };
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !env.APP_URL || origin.protocol !== 'https:')
    return json(result);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': hash,
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [person.email],
        subject: 'Ative seu acesso ao PetFeito',
        text: `Olá, ${person.nome}!\n\nVocê recebeu um convite para administrar a loja ${slug} no PetFeito.\n\nAbra o link e entre com ${person.email} para ativar seu acesso.\n${link}\n\nO convite é de uso único e vale por 48 horas.`,
      }),
    });
    result.entrega = response.ok ? 'aceita' : 'falha';
  } catch {
    result.entrega = 'falha';
  }
  return json(result);
}

export async function provision(ctx) {
  const { sql, body } = ctx;
  const slug = text(body.slug, 40).toLowerCase();
  check(
    /^[a-z0-9][a-z0-9-]{1,39}$/.test(slug) && !['master', 'api', 'admin', 'tutor'].includes(slug),
    'Escolha outro identificador com 2 a 40 letras, números ou hífens.',
  );
  const person = recipient(body);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const hash = await digest(token);
  const [created] = await sql`WITH criada AS (
    INSERT INTO lojas(slug,nome,responsavel_nome,responsavel_email,responsavel_whatsapp)
    VALUES (${slug},${text(body.nome, 60)},${person.nome},${person.email},${person.whatsapp})
    ON CONFLICT (slug) DO UPDATE SET nome=excluded.nome,
      responsavel_nome=excluded.responsavel_nome, responsavel_email=excluded.responsavel_email,
      responsavel_whatsapp=excluded.responsavel_whatsapp
    WHERE lojas.responsavel_email IS NULL AND NOT lojas.suspensa
      AND NOT EXISTS(SELECT FROM usuarios u WHERE u.loja=lojas.slug AND u.perfil='admin')
    RETURNING slug
  )
  INSERT INTO convites_admin(loja,email,nome,whatsapp,hash)
  SELECT slug,${person.email},${person.nome},${person.whatsapp},${hash} FROM criada RETURNING loja`;
  check(created, 'Este identificador já está em uso. Escolha outro.', 409);
  return deliver(ctx, person, slug, token, hash);
}

export async function inviteAdmin(ctx, slug, person, owner = false) {
  const { sql } = ctx;
  const token = crypto.randomUUID() + crypto.randomUUID();
  const hash = await digest(token);
  const [created] = await sql`
    WITH destino AS (
      SELECT slug FROM lojas WHERE slug=${slug} AND NOT suspensa
       AND (responsavel_email=${person.email})=${owner}
      FOR UPDATE
    )
    INSERT INTO convites_admin(loja,email,nome,whatsapp,hash)
    SELECT slug,${person.email},${person.nome},${person.whatsapp},${hash} FROM destino
    WHERE NOT EXISTS(SELECT FROM usuarios WHERE loja=${slug} AND email=${person.email} AND ativo)
    ON CONFLICT(loja,email) DO UPDATE SET hash=excluded.hash,nome=excluded.nome,
      whatsapp=excluded.whatsapp,expira=excluded.expira
    RETURNING loja`;
  check(created, 'Este endereço já tem acesso à loja ou o convite está indisponível.', 409);
  return deliver(ctx, person, slug, token, hash);
}

export async function invitation(ctx) {
  const { slug, body, sql } = ctx;
  const [person] = await sql`SELECT c.nome,c.email,c.whatsapp, i.email IS NOT NULL AS existente,
    i.senha_hash IS NOT NULL AS tem_senha
    FROM convites_admin c LEFT JOIN identidades i ON i.email=c.email
    WHERE c.loja=${slug} AND c.hash=${await digest(text(body.convite, 150))} AND c.expira>now()`;
  check(person, 'Convite expirado ou já utilizado. Solicite um novo convite.', 410);
  return json(person);
}

export async function team(ctx) {
  const { user, slug, sql, body } = ctx;
  adminOnly(user);
  check(user.responsavel, 'Somente o responsável pode gerenciar a equipe.', 403);
  if (body?.op === 'convidar') return inviteAdmin(ctx, slug, recipient(body));
  if (body?.op === 'revogar') {
    const [result] = await sql`DELETE FROM convites_admin WHERE loja=${slug}
      AND email=${emailAddress(body.email)} AND email<>${user.email} RETURNING email`;
    check(result, 'Convite indisponível.', 409);
  } else if (body?.op === 'desativar') {
    const [result] = await sql`WITH alterado AS (
      UPDATE usuarios SET ativo=false WHERE loja=${slug} AND id=${uuid(body.id)}
        AND perfil='admin' AND ativo AND id<>${user.id}
      RETURNING id
    ), encerradas AS (DELETE FROM sessoes WHERE usuario_id IN (SELECT id FROM alterado))
    SELECT id FROM alterado`;
    check(result, 'Acesso indisponível.', 409);
  }
  return json(
    await sql`
    SELECT id,nome,email,whatsapp,CASE WHEN email=${user.email} THEN 'Responsável' ELSE 'Ativo' END AS situacao
    FROM usuarios WHERE loja=${slug} AND perfil='admin' AND ativo
    UNION ALL SELECT NULL,nome,email,whatsapp,CASE WHEN expira>now() THEN 'Convidado' ELSE 'Expirado' END
    FROM convites_admin WHERE loja=${slug} ORDER BY nome,email`,
  );
}
