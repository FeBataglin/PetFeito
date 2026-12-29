import { setTimeout as sleep } from 'node:timers/promises';
import { neon } from '@neondatabase/serverless';
import { configuredStores, dispatch } from '../worker/whatsapp.mjs';

const types = ['confirmacao', 'lembrete', 'boletim'];
async function main() {
  const sql = neon(process.env.DATABASE_URL);
  const config = configuredStores(process.env);
  const rows =
    await sql`SELECT l.slug,l.suspensa,coalesce(l.whatsapp_worker_em>now()-interval '5 minutes',false) AS agendador,
    count(m.id) FILTER (WHERE m.estado='pendente' AND m.enviar_em<=now() AND (m.expira_em IS NULL OR m.expira_em>now()))::int AS pendentes,
    count(m.id) FILTER (WHERE m.estado='pendente' AND m.enviar_em>now())::int AS programadas,
    count(m.id) FILTER (WHERE m.estado='falha')::int AS falhas
    FROM lojas l LEFT JOIN mensagens m ON l.slug=m.loja AND m.tipo NOT IN ('aviso','promocao')
    GROUP BY l.slug ORDER BY l.slug`;
  console.table(
    rows.map((row) => {
      const store = config[row.slug];
      const missing = types.filter((type) => !store?.templates[type]);
      return {
        ...row,
        configuracao: !store
          ? 'Ausente ou inválida'
          : missing.length
            ? 'Faltam modelos de ' + missing.join(', ')
            : 'Preenchida',
      };
    }),
  );
  if (!process.env.WHATSAPP_LOJAS)
    console.log('Defina WHATSAPP_LOJAS em .dev.vars. Consulte o README do projeto.');
  if (!process.argv.includes('--enviar')) {
    console.log('Somente diagnóstico. Nenhuma mensagem foi enviada.');
    return;
  }
  if (!rows.some((row) => !row.suspensa && config[row.slug])) {
    console.error('Nenhuma loja ativa está configurada para envio.');
    process.exitCode = 1;
    return;
  }
  console.log('Agendador local em execução. Pressione Ctrl+C para sair.');
  while (true) {
    try {
      await dispatch(process.env);
    } catch {
      console.error('Falha ao processar a fila. Confira a conexão e a migração 007.');
    }
    await sleep(60000);
  }
}
main().catch(() => {
  console.error('Falha no diagnóstico. Confira DATABASE_URL e a migração 007.');
  process.exitCode = 1;
});
