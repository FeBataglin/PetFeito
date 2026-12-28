import { adminOnly, check, json, uuid } from './shared';
import { configuredStores, dispatch, sendTemplate } from '../worker/whatsapp.mjs';

// O painel e as ações usam as mesmas regras de loja, destinatário e consentimento.
export function manualMessages(sql, slug) {
  return sql`SELECT m.id,u.whatsapp FROM mensagens m
    JOIN usuarios u ON u.loja=m.loja AND u.id=m.usuario_id AND u.ativo
    LEFT JOIN agendamentos a ON a.loja=m.loja AND a.id=m.agendamento_id
    WHERE m.loja=${slug} AND m.estado='pendente' AND m.tentativas=0
      AND m.enviar_em<=now() AND (m.expira_em IS NULL OR m.expira_em>now())
      AND CASE m.tipo WHEN 'aviso' THEN u.avisos WHEN 'promocao' THEN u.promocoes
        WHEN 'confirmacao' THEN a.inicio>now() AND a.estado IN ('agendado','confirmado')
        WHEN 'boletim' THEN a.estado='concluido' OR m.boletim_id IS NOT NULL
        ELSE false END`;
}

export async function whatsapp({ sql, slug, user, env, body }) {
  adminOnly(user);
  if (body.op === 'teste') {
    const config = configuredStores(env)[slug];
    check(
      config?.templates.confirmacao,
      'Configure o modelo de confirmação do WhatsApp para esta loja.',
      409,
    );
    // O destino é o número do administrador autenticado, nunca um valor do formulário.
    let result;
    try {
      result = await sendTemplate(config, {
        nome: user.nome,
        whatsapp: user.whatsapp,
        tipo: 'confirmacao',
        texto: 'Teste do PetFeito. Nenhuma reserva foi criada.',
      });
    } catch {
      check(false, 'Sem resposta da Meta. Confira o WhatsApp antes de repetir o teste.', 502);
    }
    check(result.id, result.error, 502);
    return json({ ok: true });
  }
  const id = uuid(body.id);
  const eligible = manualMessages(sql, slug);
  if (body.op === 'enviar') {
    const config = configuredStores(env)[slug];
    check(config, 'O envio automático não está configurado para esta loja.', 409);
    const [pending] = await sql`SELECT id FROM (${eligible}) pendentes WHERE id=${id}`;
    check(pending, 'Esta mensagem não está disponível para envio.', 409);
    await dispatch(env, fetch, { slug, ids: [id] });
    const [message] = await sql`SELECT estado,erro FROM mensagens WHERE id=${id} AND loja=${slug}`;
    return json({ estado: message.estado, erro: message.erro });
  }
  check(body.op === 'manual', 'Operação inválida.');
  const [updated] = await sql`UPDATE mensagens m SET estado='manual',erro=NULL
    FROM (${eligible}) pendentes
    WHERE m.id=${id} AND m.id=pendentes.id AND m.loja=${slug}
      AND m.estado='pendente' AND m.tentativas=0
    RETURNING m.id`;
  check(updated, 'A mensagem não está mais disponível para envio. Atualize a lista.', 409);
  return json({ ok: true });
}
