import { check, json, text } from './shared';
import { digest, emailAddress, passwordDigest } from './auth';
import { provision, inviteAdmin } from './invites';
import { confirmRegistration } from './mail';

function masterCookie(url, token) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `petfeito_master=${token}; Path=/api/master; HttpOnly; SameSite=Strict; Max-Age=${token ? 43200 : 0}${secure}`;
}

async function login(ctx) {
  const { sql, body, url } = ctx;
  const email = emailAddress(body.email);
  const password = await passwordDigest(body.senha);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const hash = await digest(token);
  const access = body.ativacao
    ? sql`UPDATE plataforma SET email=${email},senha_hash=crypt(${password},gen_salt('bf',11)),
       ativacao_hash=NULL,expira=NULL WHERE senha_hash IS NULL AND expira>now()
       AND ativacao_hash=${await digest(text(body.ativacao, 100))} RETURNING unica`
    : sql`SELECT unica FROM plataforma WHERE email=${email} AND senha_hash=crypt(${password},senha_hash)`;
  const [session] = await sql`WITH acesso AS (${access}), antigas AS
    (DELETE FROM sessoes_master WHERE expira<=now())
    INSERT INTO sessoes_master(hash) SELECT ${hash} FROM acesso RETURNING expira`;
  check(
    session,
    body.ativacao ? 'Convite de ativação inválido ou expirado.' : 'E-mail ou senha incorretos.',
    401,
  );
  if (body.ativacao) confirmRegistration(ctx, email, 'master');
  return json({ ok: true }, masterCookie(url, token));
}

export async function master(ctx) {
  const { request, sql, body, url } = ctx;
  if (body?.op === 'entrar') return login(ctx);
  const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)petfeito_master=([^;]+)/)?.[1];
  const hash = token ? await digest(token) : null;
  if (body?.op === 'sair') {
    await sql`DELETE FROM sessoes_master WHERE hash=${hash}`;
    return json({ ok: true }, masterCookie(url, ''));
  }
  const [session] = await sql`SELECT 1 FROM sessoes_master WHERE hash=${hash} AND expira>now()`;
  if (!session && !body) return json({ logado: false });
  check(session, 'Entre novamente no painel da plataforma.', 401);
  if (body?.op === 'criar') return provision(ctx);
  if (body?.op === 'reenviar') {
    const [person] = await sql`SELECT responsavel_nome AS nome,responsavel_email AS email,
      responsavel_whatsapp AS whatsapp FROM lojas WHERE slug=${text(body.slug, 40)}`;
    check(person?.email, 'Responsável não encontrado.');
    return inviteAdmin(ctx, body.slug, person, true);
  }
  if (body?.op === 'suspender' || body?.op === 'reativar') {
    const suspend = body.op === 'suspender';
    const [result] = await sql`WITH alterada AS (
      UPDATE lojas SET suspensa=${suspend} WHERE slug=${text(body.slug, 40)} RETURNING slug
    ), encerrar AS (
      DELETE FROM sessoes WHERE ${suspend} AND usuario_id IN
        (SELECT id FROM usuarios WHERE loja IN (SELECT slug FROM alterada))
    ) SELECT slug FROM alterada`;
    check(result, 'Loja não encontrada.', 404);
    return json({ ok: true });
  }
  check(!body, 'Operação inválida.');
  return json({ logado: true, ...(await platformOverview(sql)) });
}

// A agenda considera a data do serviço em Brasília. Os 180 dias cobrem a maior
// janela do painel e os 90 dias anteriores, sem expor dados de pets ou tutores.
export async function platformOverview(sql) {
  const [[{ hoje }], lojas] = await sql.transaction(
    [
      sql`SELECT to_char(now() AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS hoje`,
      sql`WITH relogio AS (
      SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje
    ), agenda AS (
      SELECT loja,count(*) FILTER (WHERE estado <> 'cancelado')::int AS agendamentos,
        max(inicio) FILTER (WHERE estado='concluido') AS ultima,
        min(inicio) FILTER (WHERE estado IN ('confirmado','agendado') AND inicio>=now()) AS proxima
      FROM agendamentos GROUP BY loja
    ), dias AS (
      SELECT g.loja, hoje - (g.inicio AT TIME ZONE 'America/Sao_Paulo')::date AS anterior,
        count(*) FILTER (WHERE estado='concluido') AS concluidos,
        count(*) FILTER (WHERE estado='cancelado') AS cancelados,
        count(*) FILTER (WHERE estado IN ('agendado','confirmado')) AS abertos
      FROM agendamentos g CROSS JOIN relogio
      WHERE g.inicio >= ((hoje-179)::timestamp AT TIME ZONE 'America/Sao_Paulo')
        AND g.inicio < ((hoje+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
      GROUP BY g.loja, anterior
    ), historico AS (
      SELECT loja,jsonb_agg(jsonb_build_array(anterior,concluidos,cancelados,abertos) ORDER BY anterior) AS movimento
      FROM dias GROUP BY loja
    )
    SELECT l.slug,l.nome,l.suspensa,l.configurada,l.responsavel_email AS email,
      coalesce(a.nome,l.responsavel_nome) AS responsavel,
      coalesce(a.whatsapp,l.responsavel_whatsapp) AS whatsapp,
      a.id IS NOT NULL AS ativa,c.expira,
      (SELECT count(*)::int FROM usuarios u WHERE u.loja=l.slug AND u.ativo AND u.perfil='admin') AS admins,
      (SELECT count(*)::int FROM usuarios u WHERE u.loja=l.slug AND u.ativo AND u.perfil='tutor') AS tutores,
      (SELECT count(*)::int FROM pets p WHERE p.loja=l.slug AND p.ativo) AS pets,
      coalesce(g.agendamentos,0) AS agendamentos, g.ultima, g.proxima,
      coalesce(h.movimento,'[]'::jsonb) AS movimento
    FROM lojas l LEFT JOIN usuarios a ON a.loja=l.slug AND a.email=l.responsavel_email AND a.perfil='admin' AND a.ativo
    LEFT JOIN convites_admin c ON c.loja=l.slug AND c.email=l.responsavel_email
    LEFT JOIN agenda g ON g.loja=l.slug LEFT JOIN historico h ON h.loja=l.slug
    ORDER BY lower(l.nome),l.slug`,
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  return { hoje, lojas };
}
