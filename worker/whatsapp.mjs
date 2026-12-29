import { dispatchAnnouncements } from './announcements.mjs';
import { notifyAgenda } from './notifications.mjs';
import { neon } from '@neondatabase/serverless';

export async function sendTemplate(config, row, transport = fetch) {
  const parameters = [row.nome, row.texto];
  if (row.tipo === 'boletim')
    parameters.push(config.url + '#boletins' + (row.boletim_id ? '/' + row.boletim_id : ''));
  const response = await transport(
    `https://graph.facebook.com/${config.version}/${config.phoneId}/messages`,
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: row.whatsapp,
        type: 'template',
        template: {
          name: config.templates[row.tipo],
          language: { code: 'pt_BR' },
          components: [
            {
              type: 'body',
              parameters: parameters.map((value) => ({
                type: 'text',
                text: value.replace(/\s+/g, ' ').trim(),
              })),
            },
          ],
        },
      }),
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const code = Number(result?.error?.code);
    return {
      retry: response.status === 429,
      error: 'Meta HTTP ' + response.status + (code ? ' · código ' + code : ''),
    };
  }
  const id = result?.messages?.[0]?.id;
  return id ? { id } : { error: 'A Meta não retornou o identificador da mensagem.' };
}

export function configuredStores(env) {
  let entries;
  try {
    entries = Object.entries(JSON.parse(env.WHATSAPP_LOJAS || '{}'));
  } catch {
    return {};
  }
  return Object.fromEntries(
    entries.filter(
      ([slug, c]) =>
        /^[a-z0-9][a-z0-9-]{1,39}$/.test(slug) &&
        typeof c?.token === 'string' &&
        c.token.trim() &&
        /^\d+$/.test(c.phoneId) &&
        /^v\d+\.\d+$/.test(c.version) &&
        c.templates &&
        typeof c.templates === 'object',
    ),
  );
}

// Cada operação automática do Pages processa apenas os envios que acabou de criar.
export function deliverNew(ctx, ids) {
  if (!ids.length || !ctx.waitUntil || !Object.hasOwn(configuredStores(ctx.env), ctx.slug)) return;
  const task = dispatch(ctx.env, fetch, { slug: ctx.slug, ids }).catch(() => {
    console.error('Falha no processamento imediato do WhatsApp.');
  });
  ctx.waitUntil(task);
  return task;
}

// O bloqueio evita que o Pages e o agendador reservem a mesma mensagem.
export async function dispatch(env, transport = fetch, immediate = null) {
  const stores = configuredStores(env);
  const slugs = Object.keys(stores).filter((slug) => !immediate || slug === immediate.slug);
  if (!slugs.length) return;
  const sql = neon(env.DATABASE_URL);
  if (!immediate) {
    await sql`UPDATE lojas SET whatsapp_worker_em=now()
      WHERE slug=ANY(${slugs}::text[]) AND NOT suspensa
        AND (whatsapp_worker_em IS NULL OR whatsapp_worker_em<now()-interval '2 minutes')`;
  }
  const batch = await sql`
    WITH lote AS (
      SELECT m.id,u.nome,u.whatsapp,coalesce(m.boletim_id,b.id) AS boletim_id,
        CASE WHEN NOT u.ativo OR m.expira_em<=now() THEN false
             WHEN m.tipo='boletim' THEN true
             ELSE a.estado IN ('agendado','confirmado') AND a.inicio>now() END AS permitido
      FROM mensagens m JOIN usuarios u ON m.usuario_id=u.id
      JOIN lojas l ON l.slug=m.loja AND NOT l.suspensa
      LEFT JOIN agendamentos a ON a.id=m.agendamento_id
      LEFT JOIN boletins b ON m.tipo='boletim' AND b.agendamento_id=a.id AND b.loja=m.loja
      WHERE m.loja=ANY(${slugs}::text[]) AND m.estado='pendente' AND m.enviar_em<=now()
        AND m.tipo NOT IN ('aviso','promocao')
        AND (${!immediate} OR m.id=ANY(${immediate?.ids ?? []}::uuid[]))
      ORDER BY m.enviar_em LIMIT 10 FOR UPDATE OF m SKIP LOCKED
    )
    UPDATE mensagens m SET estado=CASE WHEN lote.permitido THEN 'processando' ELSE 'ignorada' END,
      tentativas=tentativas+1
    FROM lote WHERE m.id=lote.id
    RETURNING m.id,m.loja,m.tipo,m.texto,m.estado,m.tentativas,lote.nome,lote.whatsapp,lote.boletim_id`;

  await Promise.all(
    batch.map(async (row) => {
      if (row.estado !== 'processando') return;
      const config = stores[row.loja];
      let result = { error: 'Modelo de WhatsApp não configurado para este tipo de mensagem.' };
      if (
        row.tipo === 'boletim' &&
        !(typeof config.url === 'string' && config.url.startsWith('https://'))
      ) {
        result = { error: 'Configure o endereço HTTPS da loja para enviar o boletim.' };
      } else if (config.templates[row.tipo]) {
        try {
          result = await sendTemplate(config, row, transport);
        } catch {
          result = { error: 'Sem resposta da Meta. Confira o envio antes de tentar novamente.' };
        }
      }
      const retry = result.retry && row.tentativas < 3;
      const state = result.id ? 'aceita' : retry ? 'pendente' : 'falha';
      await sql`UPDATE mensagens SET estado=${state},referencia=${result.id || null},erro=${result.error || null},
      enviar_em=CASE WHEN ${!!retry} THEN now()+interval '5 minutes' ELSE enviar_em END
      WHERE id=${row.id} AND estado='processando'`;
    }),
  );
}

export default {
  async scheduled(_controller, env) {
    await Promise.all([dispatch(env), notifyAgenda(env), dispatchAnnouncements(env)]);
  },
};
