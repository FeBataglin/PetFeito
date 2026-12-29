import { check, json } from './shared';
import { mailOrigin } from './mail';
import { publicKey, sendPush, validEndpoint } from '../worker/push.mjs';

export async function notifications({ sql, slug, user, body, env }) {
  check(user.perfil === 'tutor', 'Entre pelo acesso de tutor.', 403);
  const { acao, endpoint = null, keys } = body;
  const chave = publicKey(env);
  const emailDisponivel = !!mailOrigin(env);
  check(endpoint === null || validEndpoint(endpoint), 'Serviço de notificações incompatível.');

  if (acao === 'email') {
    check(typeof body.ativo === 'boolean');
    if (body.ativo) {
      check(emailDisponivel, 'O envio por e-mail está indisponível.', 503);
      await sql`INSERT INTO notificacoes_destinos(loja,usuario_id) VALUES (${slug},${user.id}) ON CONFLICT DO NOTHING`;
    } else {
      await sql`DELETE FROM notificacoes_destinos WHERE loja=${slug} AND usuario_id=${user.id} AND endpoint IS NULL`;
    }
  } else if (acao === 'ativar') {
    check(chave, 'Notificações indisponíveis no servidor.', 503);
    check(
      endpoint &&
        /^B[A-Za-z0-9_-]{86}$/.test(keys?.p256dh) &&
        /^[A-Za-z0-9_-]{22}$/.test(keys?.auth),
    );
    await sql`INSERT INTO notificacoes_destinos(loja,usuario_id,endpoint,p256dh,auth)
        VALUES (${slug},${user.id},${endpoint},${keys.p256dh},${keys.auth})
        ON CONFLICT(loja,endpoint) DO UPDATE SET
          p256dh=excluded.p256dh,auth=excluded.auth,usuario_id=excluded.usuario_id,
          criado_em=CASE WHEN notificacoes_destinos.usuario_id=excluded.usuario_id
            THEN notificacoes_destinos.criado_em ELSE now() END`;
  } else if (acao === 'desativar') {
    await sql`DELETE FROM notificacoes_destinos WHERE loja=${slug} AND usuario_id=${user.id} AND endpoint=${endpoint}`;
  } else if (acao === 'testar') {
    check(chave && endpoint, 'Ative as notificações primeiro.');
    const [device] = await sql`UPDATE notificacoes_destinos SET ultimo_teste=now()
      WHERE loja=${slug} AND usuario_id=${user.id} AND endpoint=${endpoint}
        AND (ultimo_teste IS NULL OR ultimo_teste<now()-interval '15 seconds')
      RETURNING id,endpoint,p256dh,auth`;
    check(device, 'Confira a ativação e aguarde 15 segundos para testar novamente.', 429);
    const status = await sendPush(
      env,
      device,
      {
        title: 'PetFeito · Teste de notificação',
        body: 'Tudo certo! Os lembretes da sua agenda vão aparecer aqui.',
        url: '/' + slug,
      },
      60,
    ).catch((error) => {
      console.error('Teste Web Push', error.name);
      return 0;
    });
    if ([404, 410].includes(status)) {
      await sql`DELETE FROM notificacoes_destinos WHERE id=${device.id} AND usuario_id=${user.id}`;
      return json({ expirou: true, ativo: false, chave });
    }
    check(
      status,
      'Não foi possível concluir a conexão com o serviço de notificações. Tente novamente.',
      502,
    );
    if (status < 200 || status >= 300) {
      console.error('Teste Web Push · HTTP', status);
      check(
        status !== 429,
        'O serviço de notificações está limitando os testes. Aguarde um pouco e tente novamente.',
        429,
      );
      check(
        status !== 401 && status !== 403,
        'O serviço de notificações recusou a autorização do PetFeito. Avise o suporte.',
        502,
      );
      check(false, `O serviço de notificações recusou o teste (HTTP ${status}).`, 502);
    }
    return json({ aceito: true });
  } else check(acao === 'consultar');

  const [status] = await sql`SELECT
      count(*) FILTER (WHERE endpoint IS NULL)>0 AS email,
      count(*) FILTER (WHERE endpoint=${endpoint})>0 AS ativo
    FROM notificacoes_destinos WHERE loja=${slug} AND usuario_id=${user.id}`;
  return json({
    ...status,
    chave,
    emailDisponivel,
    emailTeste: /@resend\.dev\b/i.test(env.EMAIL_FROM || ''),
  });
}
