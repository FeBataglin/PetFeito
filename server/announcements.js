import { adminOnly, check, json, text, uuid } from './shared';
import { channels, dispatchAnnouncements } from '../worker/announcements.mjs';

export async function broadcast({ sql, slug, user, body, env, waitUntil }) {
  adminOnly(user);
  const { tipo, todos, push = false, email = false } = body;
  check(['aviso', 'promocao'].includes(tipo) && typeof todos === 'boolean');
  check(typeof push === 'boolean' && typeof email === 'boolean');
  check(
    todos || (Array.isArray(body.ids) && body.ids.length > 0),
    'Selecione pelo menos um tutor.',
  );
  const ids = todos ? [] : body.ids.map(uuid);
  const available = channels(env);
  check(!push || available.push, 'O envio por push está indisponível.', 409);
  check(
    !email || available.email,
    'Para enviar comunicados por e-mail, configure um remetente de domínio verificado.',
    409,
  );
  const batch = crypto.randomUUID();
  // Publicação e autorização dos destinos acontecem no mesmo instante.
  const [result] = await sql`WITH publicadas AS (
    INSERT INTO mensagens (loja,usuario_id,tipo,texto,estado)
    SELECT loja,id,${tipo},${text(body.texto, 450)},'publicada' FROM usuarios
    WHERE loja=${slug} AND perfil='tutor' AND ativo AND (${todos} OR id=ANY(${ids}::uuid[]))
      AND CASE WHEN ${tipo}::text='promocao' THEN promocoes ELSE avisos END
    RETURNING id,loja,usuario_id
  ), entregas AS (
    INSERT INTO comunicado_entregas (lote,mensagem_id,canal,destino_id)
      SELECT ${batch}::uuid,m.id,'push',d.id FROM publicadas m
      JOIN notificacoes_destinos d ON d.loja=m.loja AND d.usuario_id=m.usuario_id
      WHERE ${push} AND d.endpoint IS NOT NULL
      UNION ALL
      SELECT ${batch}::uuid,m.id,'email',NULL::uuid FROM publicadas m
      JOIN usuarios u ON u.id=m.usuario_id AND u.loja=m.loja
      WHERE ${email} AND u.email NOT ILIKE '%.invalid'
    RETURNING canal
  ) SELECT (SELECT count(*)::int FROM publicadas) AS quantidade,
      count(*) FILTER(WHERE canal='push')::int AS push,
      count(*) FILTER(WHERE canal='email')::int AS email FROM entregas`;
  check(result.quantidade, 'Nenhum tutor selecionado autorizou este tipo de mensagem.');
  if (result.push || result.email) {
    waitUntil(
      dispatchAnnouncements(env, batch, sql).catch(() =>
        console.error('Falha ao processar comunicado.'),
      ),
    );
  }
  return json(result);
}
