import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);
const slug = 'petfeito-demo';
const pets = [
  'Pipoca',
  'Nina',
  'Dora',
  'Frida',
  'Bob',
  'Caju',
  'Chico',
  'Cookie',
  'Flora',
  'Jade',
  'Tom',
  'Maya',
];
const models = {
  'Banho tranquilo para gatos': ['Adaptação', 'Contato com a água', 'Secagem suave', 'Escovação'],
  'Corte de unhas': ['Confiança', 'Toque nas patinhas', 'Pausas'],
  'Banho e hidratação': ['Comportamento', 'Banho', 'Hidratação', 'Escovação'],
  'Banho e tosa completa': ['Adaptação', 'Banho', 'Secagem', 'Tosa', 'Acabamento'],
};
const questions = ['Confiança na equipe', 'Banho', 'Secagem', 'Escovação'];
const examples = [
  [5, 5, 'O atendimento começou no horário e o resultado ficou ótimo.'],
  [4, 5, 'Gostei muito do cuidado. Um aviso quando estiver quase pronto ajudaria.'],
  [3, 4, 'Esperei um pouco na retirada. A equipe foi atenciosa.'],
  [5, 4, 'Muito carinho desde a chegada. Na próxima visita, prefiro menos perfume.'],
  [5, 5, 'A equipe respeitou as pausas e explicou cada etapa.'],
  [4, 3, 'O atendimento foi bom, mas senti falta de uma escovação melhor.'],
  [5, 5, 'O atendimento foi tranquilo e o boletim ficou uma graça!'],
  [4, 4, 'Gostei da recepção e da facilidade de agendar.'],
  [5, 5, 'Tudo foi feito como combinamos.'],
  [2, 3, 'Houve atraso e precisei ligar para saber o horário de retirada.'],
];
const reports = pets.map((nome, i) => ({
  nome,
  ordem: i,
  servico:
    i >= 9 ? 'Banho tranquilo para gatos' : i % 2 ? 'Banho e hidratação' : 'Banho e escovação',
  notas: (i >= 9
    ? models['Banho tranquilo para gatos']
    : i % 2
      ? models['Banho e hidratação']
      : questions
  ).map((nome, k) => ({ nome, nota: 5 - ((i + k) % 3 === 2 ? 1 : 0) })),
  humor: ['Brincalhão', 'Relaxado', 'Queria colo', 'Curioso', 'Feliz'][i % 5],
  recado: [
    'Pipoca já conhece a rotina e chegou procurando a bolinha. A secagem ficou mais tranquila a cada visita!',
    'Nina adorou a escovação. No fim, ficou mostrando a patinha para ganhar carinho.',
    'Neste mês, fez amizade com a equipe e aceitou bem as pausas durante o banho.',
    'O destaque do mês foi a confiança durante a secagem. Foi muito bom acompanhar essa evolução!',
    'Depois de explorar o ambiente, relaxou durante os cuidados e recebeu muito carinho.',
    'Começamos cada encontro com um tempo para brincar. O banho ficou mais tranquilo.',
  ][i % 6],
  lembrete:
    i === 1
      ? 'Durante a escovação, notamos alguns pontinhos na pelagem. Você pode conferir se há sinais de pulgas?'
      : i === 3
        ? 'Na última visita, vimos algo parecido com um carrapato atrás da orelha. Vale conferir em casa.'
        : null,
}));

async function seed() {
  const [shop] = await sql`SELECT 1 FROM lojas l WHERE l.slug=${slug} AND EXISTS
   (SELECT FROM usuarios u WHERE u.loja=l.slug AND u.email='admin@petfeito-demo.invalid' AND u.perfil='admin')`;
  if (!shop) throw Error('Crie primeiro o Clube Pitanga de demonstração.');
  const dataset = JSON.stringify(reports);
  const [templates, visits, monthly, feedback] = await sql.transaction([
    sql`UPDATE servicos s SET criterios_boletim=ARRAY(SELECT jsonb_array_elements_text(d.value))
       FROM jsonb_each(${JSON.stringify(models)}::jsonb) d WHERE s.loja=${slug} AND s.nome=d.key
       AND s.criterios_boletim IS NULL RETURNING s.id`,
    sql`INSERT INTO agendamentos(loja,pet_id,servico_id,servico,inicio,fim,estado)
     SELECT p.loja,p.id,s.id,s.nome,t.inicio,t.inicio+s.minutos*interval '1 minute','concluido'
     FROM jsonb_to_recordset(${dataset}::jsonb) AS d(nome text,ordem int,servico text)
       JOIN pets p ON p.loja=${slug} AND p.nome=d.nome AND p.ativo
       JOIN usuarios u ON u.id=p.tutor_id AND u.email LIKE '%@petfeito-demo.invalid' AND u.ativo
       JOIN servicos s ON s.loja=p.loja AND s.nome=d.servico AND s.ativo
       CROSS JOIN LATERAL (SELECT ((date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo') - interval '1 month')::date+
          d.ordem+time '10:00') AT TIME ZONE 'America/Sao_Paulo' AS inicio)t
       ON CONFLICT DO NOTHING RETURNING id`,
    sql`INSERT INTO boletins(loja,pet_id,mes,notas,humor,observacoes,lembrete,fotos,criado_em)
     SELECT p.loja,p.id,m.mes,d.notas,d.humor,
       CASE WHEN m.n=0 THEN d.recado ELSE 'Neste mês, '||p.nome||' já chegou com mais confiança. A equipe fez pausas para dar carinho entre as etapas.' END,
       CASE WHEN m.n=0 THEN d.lembrete END,
       coalesce((SELECT b.fotos FROM boletins b JOIN agendamentos a ON a.id=b.agendamento_id
          WHERE a.pet_id=p.id AND b.loja=p.loja ORDER BY cardinality(b.fotos) DESC LIMIT 1),ARRAY[p.foto]),
       CASE WHEN m.n=0 THEN now()-d.ordem*interval '1 minute' ELSE (m.mes+interval '23 days') AT TIME ZONE 'America/Sao_Paulo' + d.ordem*interval '1 hour' END
     FROM jsonb_to_recordset(${dataset}::jsonb) AS d(nome text,ordem int,notas jsonb,humor text,recado text,lembrete text)
       JOIN pets p ON p.loja=${slug} AND p.nome=d.nome AND p.ativo AND p.foto IS NOT NULL
       JOIN usuarios u ON u.id=p.tutor_id AND u.email LIKE '%@petfeito-demo.invalid' AND u.ativo
       CROSS JOIN (SELECT n,(date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')-n*interval '1 month')::date AS mes FROM generate_series(0,1)n)m
       WHERE EXISTS (SELECT FROM agendamentos a WHERE a.pet_id=p.id AND a.estado='concluido'
         AND date_trunc('month',a.inicio AT TIME ZONE 'America/Sao_Paulo')::date=m.mes)
       ON CONFLICT (loja,pet_id,mes) DO NOTHING RETURNING id`,
    sql`WITH atendimentos AS (
     SELECT a.*,p.tutor_id,row_number() OVER(ORDER BY a.inicio,a.id)-1 AS rn
     FROM agendamentos a JOIN pets p ON p.id=a.pet_id JOIN usuarios u ON u.id=p.tutor_id
     WHERE a.loja=${slug} AND a.estado='concluido' AND u.email LIKE '%@petfeito-demo.invalid'
        AND NOT (u.email='tutor@petfeito-demo.invalid' AND a.inicio>=date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')
   ) INSERT INTO avaliacoes(loja,agendamento_id,tutor_id,atendimento,servico,comentario,criado_em)
      SELECT a.loja,a.id,a.tutor_id,(ex->>0)::int,(ex->>1)::int,ex->>2,least(now(),a.fim+interval '2 hours')
      FROM atendimentos a CROSS JOIN LATERAL (SELECT ${JSON.stringify(examples)}::jsonb->(rn%${examples.length})::int AS ex) t
      WHERE rn%7<>6 ON CONFLICT DO NOTHING RETURNING agendamento_id`,
  ]);
  console.log({
    loja: slug,
    modelos: templates.length,
    visitas: visits.length,
    boletins: monthly.length,
    avaliacoes: feedback.length,
  });
}
seed().catch((e) => {
  console.error(e.code || 'Erro', e.message.slice(0, 145));
  process.exitCode = 1;
});
