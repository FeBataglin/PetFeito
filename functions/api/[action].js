import { notifications } from '../../server/notifications';
import { list } from '../../server/lists';
import { whatsapp } from '../../server/whatsapp';
import { removeRecord } from '../../server/removal';
import { recovery } from '../../server/recovery';
import { master } from '../../server/platform';
import { team, invitation } from '../../server/invites';
import { googleLogin } from '../../server/google';
import { neon } from '@neondatabase/serverless';
import { ApiError, check, json } from '../../server/shared';
import { authenticate, logout, session } from '../../server/auth';
import { dashboard, photo, shop } from '../../server/data';
import { dismissReview, evaluate, report, saveCriteria } from '../../server/monthly';
import { available, book, changeState, reschedule } from '../../server/agenda';
import { broadcast } from '../../server/announcements';
import { configure, preferences, savePet, saveService } from '../../server/admin';

const reads = {
  lista: list,
  equipe: team,
  painel: dashboard,
  foto: photo,
  horarios: available,
};
const writes = {
  notificacoes: notifications,
  whatsapp,
  excluir: removeRecord,
  equipe: team,
  agendar: book,
  reagendar: reschedule,
  estado: changeState,
  boletim: report,
  'modelo-boletim': saveCriteria,
  avaliar: evaluate,
  'ignorar-convite-avaliacao': dismissReview,
  pet: savePet,
  perfil: preferences,
  servico: saveService,
  configurar: configure,
  comunicar: broadcast,
};

async function handle(context) {
  const { request, params, env } = context;
  const url = new URL(request.url);
  const slug = url.searchParams.get('loja') || 'petfeito';
  check(/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug), 'Endereço de loja inválido.');
  check(env.DATABASE_URL, 'Conexão não configurada.', 503);
  const action = params.action;
  const ctx = {
    request,
    env,
    url,
    slug,
    action,
    clientId: env.GOOGLE_CLIENT_ID?.trim(),
    sql: neon(env.DATABASE_URL),
    waitUntil: context.waitUntil?.bind(context),
  };
  const post = request.method === 'POST';
  check(post || request.method === 'GET', 'Método inválido.', 405);
  if (post) {
    check(
      request.headers.get('Origin') === url.origin &&
        request.headers.get('Content-Type')?.split(';')[0] === 'application/json',
      'Origem inválida.',
      403,
    );
    check(Number(request.headers.get('Content-Length')) <= 1500000, 'Envie arquivos menores.', 413);
    ctx.body = await request.json();
    check(ctx.body && typeof ctx.body === 'object');
  }
  if (post && ['recuperar-senha', 'redefinir-senha'].includes(action)) return recovery(ctx);
  if (action === 'master') return master(ctx);
  if (post && ['convite', 'google', 'cadastro', 'entrar'].includes(action)) {
    const [allowed] = await ctx.sql`SELECT 1 FROM lojas WHERE slug=${slug} AND NOT suspensa`;
    check(allowed, 'Esta loja está indisponível.', 403);
    if (action === 'convite') return invitation(ctx);
    if (action === 'google') return googleLogin(ctx);
    return authenticate(ctx);
  }
  const { user, hash } = await session(ctx);
  ctx.user = user;
  if (action === 'sair' && post) return logout(ctx, hash);
  if (action === 'loja' && !post) return shop(ctx);
  check(user, 'Entre novamente para continuar.', 401);
  const routes = post ? writes : reads;
  check(Object.hasOwn(routes, action), 'Página não encontrada.', 404);
  return routes[action](ctx);
}

export async function onRequest(context) {
  try {
    return await handle(context);
  } catch (error) {
    const headers = { 'Cache-Control': 'no-store' };
    let message = 'Falha ao consultar o sistema. Tente novamente.';
    let status = 500;
    const registrationErrors = {
      PF001: 'Loja indisponível.',
      PF002: 'Confira o e-mail do convite. O link pode ter expirado ou já ter sido usado.',
      PF003: 'Aguarde a ativação da loja ou acesse o convite do administrador.',
      PF004: 'Esse e-mail já possui uma conta PetFeito. Use a senha existente ou o Google.',
      PF005: 'Esta conta já possui acesso à loja. Entre com seu e-mail ou Google.',
    };
    if (Object.hasOwn(registrationErrors, error.code)) {
      message = registrationErrors[error.code];
      status = 409;
    } else if (error instanceof ApiError) {
      message = error.message;
      status = error.status;
    } else if (context.params.action === 'boletim' && error.code === '23505') {
      message = 'Esse pet já tem um boletim publicado neste mês.';
      status = 409;
    } else if (error.code === '23P01' || error.code === '23505') {
      message = error.code === '23P01' ? 'Horário já reservado.' : 'Este registro já existe.';
      status = 409;
    } else if (error instanceof SyntaxError || error.code?.startsWith('22')) {
      message = 'Confira os dados informados.';
      status = 400;
    } else {
      console.error('Falha na API', context.params.action, error.code || error.name);
    }
    return Response.json({ error: message }, { status, headers });
  }
}
