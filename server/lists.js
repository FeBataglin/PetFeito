import { reviewFilter, suggestions, topicCounts } from './review-suggestions';
import { month } from './monthly';
import { adminOnly, check, json, uuid } from './shared';
import { manualMessages } from './whatsapp';

function distribution(sql, metric) {
  const counts = [5, 4, 3, 2, 1].map((n) => sql`count(*) FILTER(WHERE ${metric}=${n})::int`);
  return sql`ARRAY[${counts.reduce((a, b) => sql`${a},${b}`)}]`;
}

// Os filtros e a contagem usam sempre o mesmo escopo de loja e de tutor.
function definition({ sql, slug, user, url }, type) {
  const admin = user.perfil === 'admin';
  if (type === 'pets')
    return {
      columns: sql`p.id,p.nome,p.tutor_id,u.nome AS tutor,p.especie,p.raca,p.sexo,
        to_char(p.nascimento,'YYYY-MM-DD') AS nascimento,p.peso::float8 AS peso,p.cor,p.porte,p.castrado,
        (SELECT to_char(max(a.inicio) AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY')
          FROM agendamentos a WHERE a.loja=p.loja AND a.pet_id=p.id AND a.estado='concluido') AS ultima_visita,
        p.alergias,p.observacoes,CASE WHEN p.foto IS NOT NULL THEN extract(epoch FROM p.atualizado_em) END AS foto`,
      from: sql`FROM pets p JOIN usuarios u ON u.id=p.tutor_id AND u.loja=p.loja
        WHERE p.loja=${slug} AND p.ativo AND u.ativo AND (${admin} OR p.tutor_id=${user.id})`,
      fields: sql`p.nome,u.nome,p.especie,p.raca,p.sexo,p.porte,p.cor,p.alergias,p.observacoes,
        to_char(p.nascimento,'DD/MM/YYYY'),CASE WHEN ${admin} THEN u.whatsapp END`,
      order: sql`lower(p.nome),lower(u.nome),p.id`,
    };
  const period = url.searchParams.get('mes');
  if (type === 'mensais') {
    adminOnly(user);
    const start = month(period);
    return {
      columns: sql`p.id AS pet_id,p.nome AS pet,u.nome AS tutor,v.visitas,v.servicos`,
      from: sql`FROM pets p JOIN usuarios u ON u.id=p.tutor_id AND u.loja=p.loja
        CROSS JOIN LATERAL (
          SELECT count(*)::int AS visitas,string_agg(DISTINCT a.servico,', ' ORDER BY a.servico) AS servicos
          FROM agendamentos a WHERE a.loja=p.loja AND a.pet_id=p.id AND a.estado='concluido'
            AND a.inicio>=(${start}::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
            AND a.inicio<((${start}::date+interval '1 month') AT TIME ZONE 'America/Sao_Paulo')
        ) v
        WHERE p.loja=${slug} AND p.ativo AND u.ativo AND NOT EXISTS
          (SELECT FROM boletins b WHERE b.loja=p.loja AND b.pet_id=p.id AND b.mes=${start}::date)`,
      fields: sql`p.nome,u.nome,v.servicos`,
      order: sql`v.visitas DESC, lower(p.nome),p.id`,
    };
  }
  if (type === 'avaliacoes') {
    const start = period ? month(period) : null;
    const service = url.searchParams.get('servico');
    const topic = url.searchParams.get('tema');
    if (topic) adminOnly(user);
    return {
      columns: sql`a.id,a.servico,a.inicio,p.nome AS pet,u.nome AS tutor,
        v.atendimento,v.servico AS qualidade,v.comentario,v.criado_em`,
      from: sql`FROM agendamentos a JOIN pets p ON p.id=a.pet_id AND p.loja=a.loja
        JOIN usuarios u ON u.id=p.tutor_id AND u.loja=p.loja
        LEFT JOIN avaliacoes v ON v.loja=a.loja AND v.agendamento_id=a.id
        WHERE a.loja=${slug} AND a.estado='concluido'
          AND CASE WHEN ${admin} THEN v.agendamento_id IS NOT NULL
            ELSE p.tutor_id=${user.id} AND v.agendamento_id IS NULL END
          AND (${start}::date IS NULL OR (a.inicio>=(${start}::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
            AND a.inicio<((${start}::date+interval '1 month') AT TIME ZONE 'America/Sao_Paulo')))
          AND (${service || null}::uuid IS NULL OR a.servico_id=${service ? uuid(service) : null}::uuid) ${reviewFilter(sql, topic)}`,
      fields: sql`p.nome,a.servico,u.nome,v.comentario,to_char(a.inicio AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY')`,
      order: sql`v.criado_em DESC,a.inicio DESC,a.id`,
      summary: admin
        ? sql`round(avg(v.atendimento),1)::float AS atendimento,
        round(avg(v.servico),1)::float AS qualidade,
        count(*) FILTER(WHERE v.atendimento<=3 OR v.servico<=3)::int AS revisar,
        ARRAY(SELECT DISTINCT to_char(a2.inicio AT TIME ZONE 'America/Sao_Paulo','YYYY-MM')
          FROM avaliacoes v2 JOIN agendamentos a2 ON a2.id=v2.agendamento_id AND a2.loja=v2.loja
          WHERE v2.loja=${slug} ORDER BY 1 DESC) AS meses,
        ${distribution(sql, sql`v.atendimento`)} AS dist_atendimento,
        ${distribution(sql, sql`v.servico`)} AS dist_servico`
        : null,
    };
  }
  if (type === 'boletins') {
    const first = url.searchParams.get('primeiro');
    const start = period ? month(period) : null;
    return {
      columns: sql`b.id,p.nome AS pet,u.nome AS tutor,b.estrelas,b.banho,b.secagem,b.escovacao,b.tosa,b.humor,b.observacoes,
        b.notas,b.lembrete,to_char(b.mes,'YYYY-MM') AS mes,cardinality(b.fotos) AS quantidade,
        coalesce(a.inicio,b.mes::timestamp AT TIME ZONE 'America/Sao_Paulo') AS inicio,
        coalesce(a.servico,'Boletim mensal') AS servico`,
      from: sql`FROM boletins b LEFT JOIN agendamentos a ON a.id=b.agendamento_id AND a.loja=b.loja
        JOIN pets p ON p.id=coalesce(b.pet_id,a.pet_id) AND p.loja=b.loja JOIN usuarios u ON u.id=p.tutor_id
        WHERE b.loja=${slug} AND (${admin} OR p.tutor_id=${user.id})
          AND (${start}::date IS NULL OR b.mes=${start}::date)`,
      fields: sql`p.nome,u.nome,a.servico,b.humor,b.observacoes,b.notas::text,to_char(b.mes,'MM/YYYY'),
        to_char(a.inicio AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY')`,
      order: sql`(b.id=${first ? uuid(first) : null}::uuid) DESC,b.criado_em DESC,b.id`,
    };
  }
  check(type === 'mensagens', 'Lista inválida.');
  const status = sql`CASE WHEN m.estado='pendente' AND m.expira_em<=now() THEN 'ignorada' ELSE m.estado END`;
  return {
    columns: sql`m.id,m.tipo,m.momento,m.texto,m.criado_em,${status} AS estado,
        m.enviar_em,pendentes.whatsapp AS contato,m.enviar_em>now() AS futura,
        CASE WHEN ${admin} THEN m.erro END AS erro,u.nome AS destinatario`,
    from: sql`FROM mensagens m JOIN usuarios u ON u.id=m.usuario_id AND u.loja=m.loja
        LEFT JOIN (${manualMessages(sql, slug)}) pendentes ON ${admin} AND m.id=pendentes.id
        WHERE m.loja=${slug} AND (${admin} OR (m.usuario_id=${user.id} AND m.tipo IN ('aviso','promocao')))`,
    fields: sql`m.texto,m.tipo,m.momento,u.nome,
        to_char(m.criado_em AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY'),
        CASE WHEN ${admin} THEN concat_ws(' ',${status},
          to_char(m.enviar_em AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY HH24:MI'),
          CASE WHEN ${status}='pendente' THEN
            CASE WHEN m.enviar_em>now() THEN 'programada' ELSE 'na fila' END
            WHEN m.estado='manual' THEN 'enviada manualmente'
            WHEN m.estado='processando' THEN 'em processamento' END) END`,
    order: sql`m.criado_em DESC,m.enviar_em,m.id`,
  };
}

export async function list(ctx) {
  const { sql, url } = ctx;
  const params = url.searchParams;
  const page = Number(params.get('pagina') ?? 1);
  const size = Number(params.get('tamanho') ?? 10);
  const search = params.get('busca') || '';
  check(
    Number.isSafeInteger(page) &&
      page >= 1 &&
      page <= 10000000 &&
      Number.isInteger(size) &&
      size >= 1 &&
      size <= 50 &&
      search.length <= 120,
    'Parâmetros de busca inválidos.',
  );
  const { columns, from, fields, order, summary } = definition(ctx, params.get('tipo'));
  const terms = search
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[\s()+.-]+/)
    .filter(Boolean);
  // strpos trata % e _ literalmente e dispensa extensões no Neon.
  const filtered = terms.length
    ? sql`${from} AND NOT EXISTS (
      SELECT FROM unnest(${terms}::text[]) AS q(term)
      WHERE strpos(lower(regexp_replace(normalize(concat_ws(' ',${fields}),NFD),
        '[\u0300-\u036f]', '', 'g')),q.term)=0
    )`
    : from;
  const analyze = summary && !params.get('tema');
  const [[{ total, ...stats }], items, counts] = await sql.transaction(
    [
      sql`SELECT count(*)::int AS total ${summary ? sql`,${summary}` : sql``} ${filtered}`,
      sql`SELECT ${columns} ${filtered} ORDER BY ${order} LIMIT ${size} OFFSET ${(page - 1) * size}`,
      ...(analyze ? [topicCounts(sql, filtered)] : []),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  if (summary) stats.sugestoes = analyze ? suggestions(stats, counts) : [];
  return json({ items, total, resumo: summary ? stats : undefined });
}
