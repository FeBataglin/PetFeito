import { neon } from '@neondatabase/serverless';
import { mailOrigin, send } from '../server/mail.js';
import { sendPush } from './push.mjs';

export function channels(env) {
  return {
    push: !!(env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT),
    email: !!mailOrigin(env) && !/@resend\.dev\b/i.test(env.EMAIL_FROM),
  };
}

// A preferência de agenda por e-mail é independente da autorização de avisos e promoções.
export async function dispatchAnnouncements(
  env,
  batch = null,
  sql = neon(env.DATABASE_URL),
  push = sendPush,
  mail = send,
) {
  const available = channels(env);
  if (!available.push && !available.email) return;
  const rows = await sql`WITH lote AS (
    SELECT e.id,e.canal,d.endpoint,d.p256dh,d.auth,d.id AS dispositivo,u.email,
           m.tipo,m.texto,m.loja,l.nome,m.id AS mensagem,
           u.ativo AND u.perfil='tutor' AND NOT l.suspensa
             AND CASE WHEN m.tipo='promocao' THEN u.promocoes ELSE u.avisos END
             AND CASE WHEN e.canal='push' THEN d.endpoint IS NOT NULL
                      ELSE u.email NOT ILIKE '%.invalid' END AS autorizado
    FROM comunicado_entregas e
    JOIN mensagens m ON m.id=e.mensagem_id AND m.tipo IN ('aviso','promocao')
    JOIN lojas l ON l.slug=m.loja
    JOIN usuarios u ON u.id=m.usuario_id AND u.loja=m.loja
    LEFT JOIN notificacoes_destinos d ON d.id=e.destino_id AND d.loja=m.loja AND d.usuario_id=u.id
    WHERE e.estado IN ('pendente','processando') AND e.proxima<=now()
      AND (${batch}::uuid IS NULL OR e.lote=${batch}::uuid)
      AND CASE WHEN e.canal='email' THEN ${available.email}::boolean ELSE ${available.push}::boolean END
    ORDER BY e.proxima,e.id LIMIT 10 FOR UPDATE OF e SKIP LOCKED
  ) UPDATE comunicado_entregas e SET
    estado=CASE WHEN NOT lote.autorizado THEN 'ignorada' WHEN e.tentativas>=3 THEN 'falha' ELSE 'processando' END,
    tentativas=e.tentativas+1,proxima=now()+interval '3 minutes'
    FROM lote WHERE lote.id=e.id RETURNING lote.*,e.tentativas,e.estado`;

  const deliver = async (row) => {
    if (row.estado !== 'processando') return;
    const title = row.tipo === 'promocao' ? 'Promoção' : 'Aviso';
    const path = '/' + row.loja + '#comunicados';
    let status;
    try {
      if (row.canal === 'push') {
        status = await push(
          env,
          row,
          { title: row.nome + ' · ' + title, body: row.texto, url: path, tag: row.mensagem },
          3600,
        );
      } else if (/[,;<>\s]/.test(row.email)) status = 400;
      else {
        const text =
          row.nome +
          '\n\n' +
          row.texto +
          '\n\nVer comunicado no PetFeito\n' +
          mailOrigin(env) +
          path +
          '\n\nVocê pode desativar avisos e promoções em Minha conta.';
        await mail(env, row.email, 'PetFeito · ' + title, text, undefined, 'comunicado-' + row.id);
        status = 200;
      }
    } catch (error) {
      status = error.cause?.status || 0;
    }
    const retry =
      (!status || status === 408 || status === 429 || status >= 500) && row.tentativas < 3;
    const state = status >= 200 && status < 300 ? 'aceita' : retry ? 'pendente' : 'falha';
    await sql`UPDATE comunicado_entregas SET estado=${state},proxima=now()+interval '1 minute'
      WHERE id=${row.id} AND tentativas=${row.tentativas}`;
    if (row.canal === 'push' && [404, 410].includes(status))
      await sql`DELETE FROM notificacoes_destinos WHERE id=${row.dispositivo} AND auth=${row.auth}`;
  };
  for (let i = 0; i < rows.length; i += 2) await Promise.all(rows.slice(i, i + 2).map(deliver));
}
