import { configuredStores } from '../worker/whatsapp.mjs';
import { check, date, json, uuid } from './shared';

export async function shop({ sql, slug, user, clientId }) {
  const [loja] = await sql`
    SELECT slug,nome,logo,cores,configurada,suspensa,fundo_menu,fundo_paineis,to_char(abertura,'HH24:MI') AS abertura,
      to_char(fechamento,'HH24:MI') AS fechamento,dias,
      EXISTS (SELECT FROM usuarios WHERE loja=slug AND perfil='admin' AND ativo) AS ativa
    FROM lojas WHERE slug=${slug}`;
  check(loja, 'Loja não encontrada.', 404);
  check(!loja.suspensa, 'A loja está suspensa. Entre em contato com o responsável.', 403);
  return json({ loja, usuario: user || null, googleClientId: clientId || null });
}

export async function dashboard({ sql, slug, user, url, env }) {
  const admin = user.perfil === 'admin';
  const day = date(url.searchParams.get('dia'));
  const [pets, tutores, servicos, agenda, [status]] = await sql.transaction([
    sql`SELECT p.id,p.nome,p.tutor_id,u.nome AS tutor,p.especie
      FROM pets p JOIN usuarios u ON u.id=p.tutor_id
      WHERE p.loja=${slug} AND p.ativo AND u.ativo AND (${admin} OR p.tutor_id=${user.id}) ORDER BY p.nome,p.id`,
    sql`SELECT id,nome,whatsapp,email,avisos,promocoes FROM usuarios
      WHERE loja=${slug} AND ativo AND perfil='tutor' AND (${admin} OR id=${user.id}) ORDER BY nome,id`,
    sql`SELECT id,nome,minutos,ativo,CASE WHEN ${admin} THEN criterios_boletim END AS criterios_boletim FROM servicos WHERE loja=${slug} AND (${admin} OR ativo) ORDER BY nome`,
    sql`SELECT a.id,a.servico,a.inicio,a.fim,a.estado,p.id AS pet_id,p.ativo AS pet_ativo,p.nome AS pet,u.nome AS tutor,
        EXISTS(SELECT 1 FROM avaliacoes WHERE agendamento_id=a.id) AS avaliado
      FROM agendamentos a JOIN pets p ON p.id=a.pet_id JOIN usuarios u ON u.id=p.tutor_id
      WHERE a.loja=${slug} AND (${admin} OR p.tutor_id=${user.id})
        AND a.inicio >= (${day}::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
        AND a.inicio < ((${day}::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
      ORDER BY a.inicio`,
    admin
      ? sql`SELECT criterios_boletim,coalesce(whatsapp_worker_em>now()-interval '5 minutes',false) AS agendador,
          (SELECT count(*)::int FROM mensagens WHERE loja=${slug} AND estado='pendente'
           AND enviar_em<=now() AND (expira_em IS NULL OR expira_em>now())) AS pendentes
          FROM lojas WHERE slug=${slug}`
      // Escolha a última visita antes de verificar a resposta, sem convidar para visitas anteriores.
      : sql`SELECT a.id,a.inicio,a.servico,p.nome AS pet,u.nome AS tutor,
          (v.agendamento_id IS NULL AND NOT a.convite_avaliacao_ignorado) AS convidar,
          (count(*) FILTER (WHERE v.agendamento_id IS NULL) OVER ())::int AS pendentes
        FROM agendamentos a JOIN pets p ON p.loja=a.loja AND p.id=a.pet_id
          JOIN usuarios u ON u.loja=p.loja AND u.id=p.tutor_id
          LEFT JOIN avaliacoes v ON v.loja=a.loja AND v.agendamento_id=a.id
        WHERE a.loja=${slug} AND p.tutor_id=${user.id} AND a.estado='concluido'
        ORDER BY a.inicio DESC,a.id DESC LIMIT 1`,
  ]);
  const config = admin ? configuredStores(env)[slug] : undefined;
  const whatsapp = admin
    ? {
        agendador: status.agendador,
        pendentes: status.pendentes,
        imediato: !!config,
        teste: !!config?.templates.confirmacao,
      }
    : undefined;
  return json({
    pets,
    tutores,
    servicos,
    agenda,
    whatsapp,
    criterios: status?.criterios_boletim,
    avaliacoesPendentes: admin ? undefined : (status?.pendentes ?? 0),
    conviteAvaliacao: status?.convidar
      ? { id: status.id, inicio: status.inicio, servico: status.servico, pet: status.pet, tutor: status.tutor }
      : undefined,
  });
}

export async function photo({ sql, slug, user, url }) {
  const id = uuid(url.searchParams.get('id'));
  const admin = user.perfil === 'admin';
  const index = Number(url.searchParams.get('numero'));
  const [record] = index
    ? await sql`SELECT b.fotos[${index}::int] AS foto FROM boletins b
        LEFT JOIN agendamentos a ON a.loja=b.loja AND a.id=b.agendamento_id JOIN pets p ON p.loja=b.loja AND p.id=coalesce(b.pet_id,a.pet_id)
        WHERE b.id=${id} AND b.loja=${slug} AND (${admin} OR p.tutor_id=${user.id})`
    : await sql`SELECT foto FROM pets WHERE id=${id} AND loja=${slug} AND ativo
        AND (${admin} OR tutor_id=${user.id})`;
  check(record?.foto, 'Foto não encontrada.', 404);
  const [type, base64] = record.foto.split(',');
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      'Content-Type': type === 'data:image/png;base64' ? 'image/png' : 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
