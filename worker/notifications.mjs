import { neon } from '@neondatabase/serverless';
import { mailOrigin, send } from '../server/mail.js';
import { publicKey, sendPush } from './push.mjs';

// Pages processa a confirmação de uma reserva. O cron também recupera falhas transitórias.
// A janela de envio vem da agenda. O estado de entrega do WhatsApp é independente.
export async function notifyAgenda(
  env,
  messageId = null,
  sql = neon(env.DATABASE_URL),
  push = sendPush,
  mail = send,
) {
  const origin = mailOrigin(env);
  const enabled = !!publicKey(env);
  if (!origin && !enabled) return;
  const batch = await sql`
    WITH candidatos AS (
      SELECT m.id AS mensagem,d.id AS destino,d.endpoint,d.p256dh,d.auth,u.email,l.nome,m.loja,
        m.tipo,m.texto,m.momento,m.agendamento_id,
        greatest(1,least(900,extract(epoch FROM least(m.expira_em,a.inicio)-now())::int)) AS ttl
      FROM mensagens m
      JOIN notificacoes_destinos d ON d.loja=m.loja AND d.usuario_id=m.usuario_id
      JOIN usuarios u ON u.id=d.usuario_id AND u.loja=d.loja AND u.ativo AND u.perfil='tutor'
      JOIN lojas l ON l.slug=m.loja AND NOT l.suspensa
      JOIN agendamentos a ON a.loja=m.loja AND a.id=m.agendamento_id
      JOIN pets p ON p.loja=a.loja AND p.id=a.pet_id AND p.ativo AND p.tutor_id=u.id
      LEFT JOIN notificacoes_envios e ON e.mensagem_id=m.id AND e.destino_id=d.id
      WHERE (${messageId}::uuid IS NULL OR m.id=${messageId}::uuid)
        AND CASE WHEN d.endpoint IS NULL THEN ${!!origin}::boolean ELSE ${enabled}::boolean END
        AND a.estado IN ('agendado','confirmado') AND a.inicio>now()
        AND (m.tipo='confirmacao' AND a.estado='confirmado' OR m.tipo='lembrete' AND m.momento IN ('vespera','3h'))
        AND m.enviar_em BETWEEN d.criado_em AND now() AND m.expira_em>now()
        AND (e.estado IS NULL OR (e.estado='processando' AND e.tentativas<3
          AND e.atualizado_em < now()-interval '90 seconds'))
      ORDER BY m.enviar_em LIMIT 12
    ), reservados AS (
      INSERT INTO notificacoes_envios AS e (mensagem_id,destino_id,estado)
        SELECT mensagem,destino,'processando' FROM candidatos
      ON CONFLICT (mensagem_id,destino_id) DO UPDATE
        SET atualizado_em=now(),tentativas=e.tentativas+1
        WHERE e.estado='processando' AND e.tentativas<3 AND e.atualizado_em<now()-interval '90 seconds'
      RETURNING mensagem_id,destino_id,tentativas
    ) SELECT c.*,r.tentativas FROM reservados r JOIN candidatos c
      ON r.mensagem_id=c.mensagem AND r.destino_id=c.destino`;

  // Limita a concorrência também nas conexões de saída do Worker.
  for (let i = 0; i < batch.length; i += 3) {
    await Promise.all(
      batch.slice(i, i + 3).map(async (row) => {
        const title =
          row.tipo === 'confirmacao'
            ? 'Agendamento confirmado'
            : row.momento === 'vespera'
              ? 'Lembrete para amanhã'
              : 'Lembrete de agendamento';
        const url = '/' + row.loja;
        let status;
        try {
          if (row.endpoint) {
            status = await push(
              env,
              row,
              { title: row.nome + ' · ' + title, body: row.texto, url, tag: row.agendamento_id },
              row.ttl,
            );
          } else {
            if (/[,;<>\s]/.test(row.email) || /\.invalid$/i.test(row.email)) status = 400;
            else {
              await mail(
                env,
                row.email,
                'PetFeito · ' + title,
                row.nome +
                  '\n\n' +
                  row.texto +
                  '\n\nVer minha agenda\n' +
                  origin +
                  url +
                  '\n\nAltere seus lembretes em Minha conta.',
              );
              status = 200;
            }
          }
        } catch (error) {
          status = error.cause?.status || 0;
        }
        if (row.endpoint && [404, 410].includes(status)) {
          await sql`DELETE FROM notificacoes_destinos WHERE id=${row.destino} AND auth=${row.auth}`;
          return;
        }
        const retry = !status || status >= 500 || status === 429 || status === 408;
        const state =
          status >= 200 && status < 300
            ? 'aceita'
            : retry && row.tentativas < 3
              ? 'processando'
              : 'falha';
        await sql`UPDATE notificacoes_envios SET estado=${state},atualizado_em=now()
        WHERE mensagem_id=${row.mensagem} AND destino_id=${row.destino}`;
      }),
    );
  }
}

export function notifyNow(ctx, id) {
  if (id && ctx.waitUntil)
    ctx.waitUntil(
      notifyAgenda(ctx.env, id, ctx.sql).catch(() => {
        console.error('Falha ao processar notificações da agenda.');
      }),
    );
}
