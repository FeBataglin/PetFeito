import { check, json } from './shared';
import { mailOrigin, send } from './mail';
import { digest, emailAddress, passwordDigest } from './auth';

const invalid = 'Este link é inválido ou expirou. Solicite um novo link.';
const unavailable =
  'O envio de e-mails de recuperação não está configurado. Entre em contato com o suporte da plataforma.';

async function issue(ctx, perfil, email, origin) {
  const { sql, slug, request, env } = ctx;
  const master = perfil === 'master';
  const source = await digest(request.headers.get('CF-Connecting-IP') || 'local');
  const token = crypto.randomUUID() + crypto.randomUUID();
  const hash = await digest(token);
  const account = master
    ? sql`SELECT email, NULL::text AS loja, NULL::uuid AS usuario_id
      FROM plataforma WHERE email=${email} AND senha_hash IS NOT NULL`
    : sql`SELECT u.email,u.loja,u.id AS usuario_id FROM usuarios u
      JOIN identidades i ON i.email=u.email JOIN lojas l ON l.slug=u.loja
      WHERE u.loja=${slug} AND u.email=${email} AND u.perfil=${perfil}
        AND u.ativo AND NOT l.suspensa AND i.senha_hash IS NOT NULL`;
  const [, , created] = await sql.transaction([
    sql`DELETE FROM limites_recuperacao WHERE expira<=now()`,
    sql`DELETE FROM recuperacoes_senha WHERE expira<=now()`,
    sql`WITH limite AS (
      INSERT INTO limites_recuperacao AS l(origem_hash) VALUES (${source})
      ON CONFLICT (origem_hash) DO UPDATE SET tentativas=l.tentativas+1
        WHERE l.tentativas<12 RETURNING 1
    ), conta AS (${account})
    INSERT INTO recuperacoes_senha AS r(email,master,perfil,loja,usuario_id,token_hash)
    SELECT email,${master},${perfil},loja,usuario_id,${hash} FROM conta CROSS JOIN limite
    ON CONFLICT (email,master) DO UPDATE SET
      perfil=excluded.perfil,loja=excluded.loja,usuario_id=excluded.usuario_id,
      token_hash=excluded.token_hash,solicitado_em=excluded.solicitado_em,expira=excluded.expira
      WHERE r.solicitado_em <= now()-interval '90 seconds'
    RETURNING 1`,
  ]);
  if (!created.length) return;
  const path = master ? '/master' : '/' + slug + (perfil === 'admin' ? '/admin' : '');
  const link = origin + path + '#redefinir=' + token;
  const access = master
    ? 'painel do proprietário'
    : 'acesso de ' + (perfil === 'admin' ? 'administrador' : 'tutor') + ' em /' + slug;
  try {
    await send(
      env,
      email,
      'PetFeito · Redefina sua senha',
      'Recebemos um pedido para redefinir a senha do ' +
        access +
        '.\n\n' +
        link +
        '\n\nO link vale por 30 minutos e só pode ser usado uma vez. Se você não fez o pedido, ignore esta mensagem.',
    );
  } catch (error) {
    await sql`DELETE FROM recuperacoes_senha WHERE token_hash=${hash}`;
    throw error;
  }
}

async function reset(ctx, perfil) {
  const { sql, slug, body, env } = ctx;
  check(typeof body.token === 'string' && /^[a-f0-9-]{72}$/.test(body.token), invalid);
  const hash = await digest(body.token);
  const password = await passwordDigest(body.senha);
  const master = perfil === 'master';
  const membership = master
    ? sql`r.master`
    : sql`NOT r.master AND r.loja=${slug} AND EXISTS (
    SELECT FROM usuarios u JOIN lojas l ON l.slug=u.loja
    WHERE u.id=r.usuario_id AND u.email=r.email AND u.loja=r.loja AND u.perfil=r.perfil
      AND u.ativo AND NOT l.suspensa
  )`;
  const update = master
    ? sql`UPDATE plataforma p SET senha_hash=crypt(${password},gen_salt('bf',11))
        FROM valido v WHERE p.email=v.email AND p.senha_hash IS NOT NULL RETURNING p.email`
    : sql`UPDATE identidades i SET senha_hash=crypt(${password},gen_salt('bf',11))
        FROM valido v WHERE i.email=v.email AND i.senha_hash IS NOT NULL RETURNING i.email`;
  const expire = master
    ? sql`DELETE FROM sessoes_master WHERE EXISTS(SELECT FROM alterada)`
    : sql`DELETE FROM sessoes s USING usuarios u,alterada a
        WHERE s.usuario_id=u.id AND u.email=a.email`;
  // Uma única instrução consome o link, troca a senha e encerra as sessões.
  const [changed] = await sql`WITH valido AS (
      DELETE FROM recuperacoes_senha r WHERE r.token_hash=${hash} AND r.expira>now()
        AND r.perfil=${perfil} AND ${membership} RETURNING r.email
    ), alterada AS (${update}), encerradas AS (${expire})
    SELECT email FROM alterada`;
  check(changed, invalid);
  if (env.RESEND_API_KEY && env.EMAIL_FROM)
    ctx.waitUntil(
      send(
        env,
        changed.email,
        'PetFeito · Senha alterada',
        'A senha ' +
          (master ? 'do painel do proprietário' : 'da sua conta PetFeito') +
          ' foi alterada. Se você não fez essa alteração, entre em contato com o suporte da plataforma.',
      ).catch(() => console.error('Falha no aviso de senha alterada.')),
    );
  return json({ ok: true });
}

export async function recovery(ctx) {
  const { body, action, env } = ctx;
  const perfil = body.perfil;
  check(['master', 'admin', 'tutor'].includes(perfil), 'Acesso inválido.');
  if (action === 'redefinir-senha') return reset(ctx, perfil);
  const email = emailAddress(body.email);
  check(!/[,;<>]/.test(email), 'Informe um e-mail válido.');
  const origin = mailOrigin(env);
  check(origin, unavailable, 503);
  // A resposta pública não depende da existência da conta ou da entrega.
  ctx.waitUntil(
    issue(ctx, perfil, email, origin).catch((error) => {
      if (error.message === 'Falha de entrega' && error.cause) {
        console.error('Recuperação de senha · Resend', error.cause.status, error.cause.type);
      } else {
        const code = /^[A-Z0-9]{5}$/.test(error.code ?? '') ? error.code : 'erro interno';
        console.error('Falha no pedido de recuperação de senha.', code);
      }
    }),
  );
  return json({ ok: true });
}
