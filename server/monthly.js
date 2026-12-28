import { deliverNew } from '../worker/whatsapp.mjs';
import { adminOnly, check, date, image, json, text, uuid } from './shared';

export function month(value) {
  check(typeof value === 'string' && /^\d{4}-\d{2}$/.test(value), 'Selecione o mês.');
  return date(value + '-01');
}

function score(value) {
  check(Number.isInteger(value) && value >= 1 && value <= 5, 'Escolha uma nota de 1 a 5 estrelas.');
  return value;
}

function criteria(values) {
  check(
    Array.isArray(values) && values.length >= 1 && values.length <= 8,
    'Escolha de 1 a 8 critérios.',
  );
  const names = values.map((v) => text(v, 40).replace(/\s+/g, ' '));
  check(
    new Set(names.map((n) => n.toLowerCase())).size === names.length,
    'Use nomes diferentes para os critérios.',
  );
  return names;
}

function preference(sql, slug, service, names) {
  return service
    ? sql`UPDATE servicos SET criterios_boletim=${names}::text[]
        WHERE loja=${slug} AND id=${uuid(service)} RETURNING loja`
    : sql`UPDATE lojas SET criterios_boletim=${names}::text[] WHERE slug=${slug} RETURNING slug AS loja`;
}

export async function saveCriteria({ sql, slug, user, body }) {
  adminOnly(user);
  const [updated] = await preference(sql, slug, body.servico_id, criteria(body.criterios));
  check(updated, 'Modelo indisponível nesta loja.', 404);
  return json({ ok: true });
}

export async function report(ctx) {
  const { sql, slug, user, body } = ctx;
  adminOnly(user);
  const period = month(body.mes);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
  check(period <= today, 'Escolha o mês atual ou um anterior.');
  const names = criteria(body.criterios);
  check(Array.isArray(body.notas) && body.notas.length === names.length, 'Confira as notas.');
  const notes = names.flatMap((nome, i) =>
    body.notas[i] === null ? [] : [{ nome, nota: score(body.notas[i]) }],
  );
  check(notes.length, 'Avalie pelo menos um critério.');
  const mood = body.humor == null ? null : text(body.humor, 40);
  const reminder = body.lembrete == null ? null : text(body.lembrete, 350);
  check(
    Array.isArray(body.fotos) && body.fotos.length >= 1 && body.fotos.length <= 3,
    'Escolha de uma a três fotos.',
  );
  const photos = body.fotos.map(image);
  const id = uuid(body.pet_id);
  const pet = await sql`SELECT p.id FROM pets p JOIN usuarios u ON u.loja=p.loja AND p.tutor_id=u.id
    WHERE p.id=${id} AND p.loja=${slug} AND p.ativo AND u.ativo AND u.perfil='tutor'`;
  check(pet.length, 'Pet ou tutor indisponível nesta loja.', 404);
  const settings =
    body.salvarModelo === true
      ? preference(sql, slug, body.servico_id, names)
      : sql`SELECT ${slug}::text AS loja`;
  const [created] = await sql`
    WITH modelo AS (${settings}), novo AS (
      INSERT INTO boletins(loja,pet_id,mes,notas,humor,observacoes,lembrete,fotos)
      SELECT p.loja,p.id,${period}::date,${JSON.stringify(notes)}::jsonb,${mood},
        ${text(body.observacoes, 1000, false)},${reminder},${photos}::text[]
      FROM pets p JOIN usuarios u ON u.loja=p.loja AND u.id=p.tutor_id
        JOIN modelo m ON m.loja=p.loja
      WHERE p.id=${id} AND p.loja=${slug} AND p.ativo AND u.ativo AND u.perfil='tutor' FOR SHARE OF u,p
      RETURNING id,loja,pet_id,mes,lembrete
    )
    INSERT INTO mensagens(loja,usuario_id,boletim_id,tipo,texto)
    SELECT n.loja,p.tutor_id,n.id,'boletim','O boletim de '||p.nome||' de '||to_char(n.mes,'MM/YYYY')||
      ' já está disponível.'||coalesce(' Lembrete da equipe: '||n.lembrete,'')
    FROM novo n JOIN pets p ON p.id=n.pet_id AND p.loja=n.loja RETURNING id`;
  check(created, 'Confira se o modelo, o pet e o tutor continuam disponíveis.', 409);
  deliverNew(ctx, [created.id]);
  return json(created);
}

export async function dismissReview({ sql, slug, user, body }) {
  check(user.perfil === 'tutor', 'Somente o tutor pode ignorar o convite.', 403);
  const [visit] = await sql`UPDATE agendamentos a SET convite_avaliacao_ignorado=true
    FROM pets p WHERE a.loja=${slug} AND a.id=${uuid(body.agendamento_id)} AND a.estado='concluido'
      AND p.loja=a.loja AND p.id=a.pet_id AND p.tutor_id=${user.id}
    RETURNING a.id`;
  check(visit, 'Atendimento indisponível.', 404);
  return json({ ok: true });
}

export async function evaluate({ sql, slug, user, body }) {
  check(user.perfil === 'tutor', 'Somente o tutor pode avaliar o atendimento.', 403);
  const [result] =
    await sql`INSERT INTO avaliacoes(loja,agendamento_id,tutor_id,atendimento,servico,comentario)
    SELECT a.loja,a.id,p.tutor_id,${score(body.atendimento)},${score(body.servico)},${text(body.comentario, 1000, false)}
    FROM agendamentos a JOIN pets p ON p.id=a.pet_id AND p.loja=a.loja
    WHERE a.loja=${slug} AND a.id=${uuid(body.agendamento_id)} AND a.estado='concluido' AND p.tutor_id=${user.id}
    ON CONFLICT DO NOTHING RETURNING agendamento_id`;
  check(result, 'Atendimento indisponível ou já avaliado.', 409);
  return json({ ok: true });
}
