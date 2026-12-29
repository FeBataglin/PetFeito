import { notifyNow } from '../worker/notifications.mjs';
import { deliverNew } from '../worker/whatsapp.mjs';
import { adminOnly, check, date, json, uuid } from './shared';

function slots(sql, slug, service, day, booking = null) {
  // Ao reagendar, preserve a duração contratada mesmo que o catálogo tenha mudado.
  const source = booking
    ? sql`SELECT a.servico_id AS id,a.servico AS nome,a.fim-a.inicio AS duracao,a.inicio AS atual
      FROM agendamentos a JOIN pets p ON p.id=a.pet_id JOIN usuarios u ON u.id=p.tutor_id
      WHERE a.loja=${slug} AND a.id=${booking} AND a.estado IN ('agendado','confirmado')
        AND p.ativo AND u.ativo FOR SHARE OF u,p`
    : sql`SELECT id,nome,minutos * interval '1 minute' AS duracao,NULL::timestamptz AS atual
      FROM servicos WHERE loja=${slug} AND id=${service} AND ativo`;
  return sql`
    SELECT s.id,s.nome,horario AS inicio,horario + duracao AS fim
    FROM lojas l CROSS JOIN (${source}) s
    CROSS JOIN LATERAL generate_series(
      (${day}::date+l.abertura) AT TIME ZONE 'America/Sao_Paulo',
      (${day}::date+l.fechamento) AT TIME ZONE 'America/Sao_Paulo' - duracao,
      interval '15 minutes'
    ) horario
    WHERE l.slug=${slug} AND horario > now() AND horario IS DISTINCT FROM s.atual
      AND extract(dow FROM ${day}::date)::int = ANY(l.dias)
      AND NOT EXISTS (
        SELECT 1 FROM agendamentos a WHERE a.loja=l.slug AND a.estado <> 'cancelado'
          AND a.id IS DISTINCT FROM ${booking}::uuid
          AND tstzrange(a.inicio,a.fim,'[)') && tstzrange(horario,horario+duracao,'[)')
      )`;
}

export async function available({ sql, slug, url, user }) {
  const booking = url.searchParams.get('agendamento');
  if (booking !== null) {
    adminOnly(user);
    uuid(booking);
  }
  const service = booking ? null : uuid(url.searchParams.get('servico'));
  const day = date(url.searchParams.get('dia'));
  return json(
    await sql`SELECT inicio,fim FROM (${slots(sql, slug, service, day, booking)}) vagas ORDER BY inicio`,
  );
}

export async function book(ctx) {
  const { sql, slug, body, user } = ctx;
  const tutor = user.perfil === 'admin' ? uuid(body.tutor_id) : user.id;
  check(body.confirmar === true, 'Confirme os dados antes de reservar.');
  const options = slots(sql, slug, uuid(body.servico_id), date(body.dia));
  check(Number.isFinite(Date.parse(body.inicio)), 'Escolha um horário.');
  const reservation = sql`
      INSERT INTO agendamentos (loja,pet_id,servico_id,servico,inicio,fim,estado)
      SELECT p.loja,p.id,v.id,v.nome,v.inicio,v.fim,'confirmado'
      FROM pets p JOIN usuarios u ON u.id=p.tutor_id AND u.loja=p.loja
      CROSS JOIN (${options}) v
      WHERE p.loja=${slug} AND p.id=${uuid(body.pet_id)}
        AND p.ativo AND u.ativo AND u.perfil='tutor' AND p.tutor_id=${tutor}
        AND v.inicio=${body.inicio}::timestamptz FOR SHARE OF u,p
      RETURNING *`;
  return saveBooking(ctx, reservation);
}

export async function reschedule(ctx) {
  const { sql, slug, user, body } = ctx;
  adminOnly(user);
  const id = uuid(body.id);
  check(body.confirmar === true, 'Confirme a mudança de horário.');
  check(
    Number.isFinite(Date.parse(body.inicio)) && Number.isFinite(Date.parse(body.anterior)),
    'Escolha um horário.',
  );
  const options = slots(sql, slug, null, date(body.dia), id);
  const reservation = sql`
    WITH envios AS (
      SELECT estado FROM mensagens WHERE loja=${slug} AND agendamento_id=${id}
      AND tipo IN ('confirmacao','lembrete') FOR UPDATE
    )
    UPDATE agendamentos a SET inicio=v.inicio,fim=v.fim,estado='confirmado'
    FROM (${options}) v
    WHERE a.loja=${slug} AND a.id=${id} AND a.estado IN ('agendado','confirmado')
      AND a.inicio=${body.anterior}::timestamptz AND v.inicio=${body.inicio}::timestamptz
      AND NOT EXISTS (SELECT FROM envios WHERE estado='processando')
    RETURNING a.*`;
  return saveBooking(ctx, reservation, true);
}

async function saveBooking(ctx, reservation, rescheduling = false) {
  const { sql } = ctx;
  // Libera as chaves únicas da fila anterior sem apagar o histórico de envios.
  const [created] = await sql`
    WITH reserva AS (${reservation}), anteriores AS (
      UPDATE mensagens m SET agendamento_id=NULL,
        estado=CASE WHEN m.estado='pendente' THEN 'ignorada' ELSE m.estado END
      FROM reserva r WHERE ${rescheduling} AND m.agendamento_id=r.id AND m.loja=r.loja
        AND m.tipo IN ('confirmacao','lembrete')
      RETURNING m.id
    ), fila AS (
      INSERT INTO mensagens (loja,usuario_id,agendamento_id,tipo,texto,enviar_em,momento,expira_em)
      SELECT r.loja,p.tutor_id,r.id,t.tipo,
        r.servico || ' de ' || p.nome || ' em ' ||
        to_char(r.inicio AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY "às" HH24:MI'),
        t.quando,t.momento,t.expira_em
      FROM reserva r JOIN pets p ON p.id=r.pet_id JOIN lojas l ON l.slug=r.loja
      CROSS JOIN (SELECT count(*) FROM anteriores) arquivadas
      CROSS JOIN LATERAL (
        SELECT 'confirmacao' AS tipo, now() AS quando, '' AS momento, r.inicio AS expira_em
        UNION ALL
        SELECT 'lembrete',h.enviar_em,h.momento,h.expira_em
        FROM plano_lembretes(r.inicio,l.abertura,l.fechamento) h
        WHERE h.enviar_em>now()
      ) t
      RETURNING id,tipo
    ) SELECT id,(SELECT id FROM fila WHERE tipo='confirmacao') AS mensagem FROM reserva`;
  check(
    created,
    rescheduling
      ? 'Não foi possível reagendar. Atualize a agenda e confira se o horário continua disponível.'
      : 'Esse horário não está mais disponível. Selecione outro.',
    409,
  );
  notifyNow(ctx, created.mensagem);
  deliverNew(ctx, [created.mensagem]);
  return json({ id: created.id });
}

export async function changeState(ctx) {
  const { sql, slug, body, user } = ctx;
  const state = body.estado;
  check(['cancelado', 'confirmado', 'concluido'].includes(state));
  if (state === 'concluido') adminOnly(user);
  const [updated] = await sql`
    WITH alterado AS (
      UPDATE agendamentos a SET estado=${state}
      FROM pets p WHERE a.pet_id=p.id AND a.loja=${slug} AND a.id=${uuid(body.id)}
        AND a.inicio=coalesce(${body.inicio ?? null}::timestamptz,a.inicio)
        AND (${user.perfil === 'admin'} OR (p.tutor_id=${user.id} AND a.inicio>now()))
        AND a.estado IN ('agendado','confirmado')
        AND (${state}::text <> 'confirmado' OR a.estado='agendado')
        AND (${state}::text <> 'concluido' OR (a.estado='confirmado' AND a.inicio<=now()))
      RETURNING a.id
    ), cancelar AS (
      UPDATE mensagens SET estado='ignorada'
      WHERE agendamento_id IN (SELECT id FROM alterado) AND estado='pendente'
        AND ${state}::text IN ('cancelado','concluido')
    ) SELECT a.id, m.id AS mensagem FROM alterado a LEFT JOIN mensagens m ON m.agendamento_id=a.id
      AND m.tipo='confirmacao' AND m.loja=${slug}`;
  check(updated, 'Não foi possível alterar este agendamento.', 409);
  if (state === 'confirmado' && updated.mensagem) {
    notifyNow(ctx, updated.mensagem);
    deliverNew(ctx, [updated.mensagem]);
  }
  return json({ id: updated.id });
}
