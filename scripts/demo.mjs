import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const slug = 'petfeito-demo';
const domain = '@petfeito-demo.invalid';
const name = 'Clube Pitanga';
const location = '.wrangler/acessos-demo.txt';
const folder = '.wrangler/fotos-demo';
const people = [
  'Marina Salles',
  'Helena Duarte',
  'Caio Avelar',
  'Lívia Reis',
  'Gustavo Luz',
  'Yasmin Rocha',
  'Isabela Prado',
  'Vicente Flores',
  'Nina Mendonça',
  'Renato Prado',
  'Débora Santiago',
  'Luan Santos',
  'Rafaela Sol',
  'César Neves',
  'Letícia Nunes',
  'Bruno Lima',
];
// Retratos de demonstração do Unsplash (https://unsplash.com/license).
const images = {
  1: '1587300003388-59208cc962cb',
  2: '1558788353-f76d92427f16',
  3: '1537151608828-ea2b11777ee8',
  4: '1517849845537-4d257902454a',
  5: '1517423440428-a5a00ad493e8',
  6: '1477884213360-7e9d7dcc1e48',
  7: '1583511655857-d19b40a7a54e',
  8: '1583511655826-05700d52f4d9',
  10: '1611003228941-98852ba62227',
  11: '1543466835-00a7907e9de1',
  12: '1583337130417-3346a1be7dee',
  13: '1518717758536-85ae29035b6d',
  15: '1588943211346-0908a1fb0b01',
  17: '1568572933382-74d440642117',
  19: '1583511666372-62fc211f8377',
  20: '1495360010541-f48722b34f7d',
  21: '1514888286974-6c03e2ca1dba',
  22: '1573865526739-10659fec78a5',
  24: '1518791841217-8f162f1e1131',
  26: '1574158622682-e40e69881006',
  27: '1592194996308-7b43878e84a6',
  28: '1533738363-b7f9aef128ce',
  29: '1526336024174-e58f5cdd8e13',
  30: '1561948955-570b270e7c36',
  31: '1571566882372-1598d88abd90',
  34: '1554456854-55a089fd4cb2',
  38: '1505628346881-b72b27e84530',
};
const pets = [
  // nome, responsável, foto, espécie, raça, sexo, porte, peso, pelagem
  ['Pipoca', 1, 7, 'Cachorro', 'Buldogue francês', 'Fêmea', 'Pequeno', 10.5, 'Caramelo'],
  ['Romeu', 1, 22, 'Gato', 'Maine Coon', 'Macho', 'Grande', 7.3, 'Ruivo'],
  ['Nina', 1, 1, 'Cachorro', 'Border Collie', 'Fêmea', 'Médio', 17.8, 'Branco e marrom'],
  ['Amora', 2, 8, 'Cachorro', 'Maltipoo', 'Fêmea', 'Pequeno', 4.8, 'Creme'],
  ['Bento', 3, 4, 'Cachorro', 'Pug', 'Macho', 'Pequeno', 8.2, 'Preto'],
  ['Caju', 4, 3, 'Cachorro', 'Corgi', 'Macho', 'Pequeno', 6.4, 'Caramelo e branco'],
  [
    'Zeca',
    5,
    6,
    'Cachorro',
    'Sem raça definida',
    'Macho',
    'Médio',
    16.9,
    'Branco com manchas pretas',
  ],
  ['Dora', 6, 2, 'Cachorro', 'Golden Retriever', 'Fêmea', 'Grande', 27.6, 'Dourado'],
  ['Frida', 7, 17, 'Cachorro', 'Husky siberiano', 'Fêmea', 'Grande', 22.3, 'Cinza e branco'],
  ['Chico', 8, 11, 'Cachorro', 'Beagle', 'Macho', 'Médio', 12.6, 'Tricolor'],
  ['Cookie', 9, 13, 'Cachorro', 'Labrador', 'Macho', 'Grande', 31.2, 'Chocolate'],
  ['Flora', 10, 15, 'Cachorro', 'Sem raça definida', 'Fêmea', 'Médio', 14.7, 'Dourado e branco'],
  ['Tom', 11, 20, 'Gato', 'Sem raça definida', 'Macho', 'Médio', 5.7, 'Tigrado'],
  ['Luna', 12, 21, 'Gato', 'Sem raça definida', 'Fêmea', 'Pequeno', 3.8, 'Preto e branco'],
  ['Jade', 13, 30, 'Gato', 'British Shorthair', 'Fêmea', 'Médio', 4.2, 'Branco'],
  ['Biscoito', 14, 10, 'Cachorro', 'Golden Retriever', 'Macho', 'Grande', 9.3, 'Creme'],
  ['Bob', 15, 38, 'Cachorro', 'Chow Chow', 'Macho', 'Grande', 28, 'Canela'],
  ['Pérola', 5, 24, 'Gato', 'Sem raça definida', 'Fêmea', 'Médio', 4.1, 'Cinza e branco'],
  ['Simba', 7, 31, 'Gato', 'Sem raça definida', 'Macho', 'Médio', 5.1, 'Ruivo'],
  ['Maya', 10, 26, 'Gato', 'Sem raça definida', 'Fêmea', 'Médio', 4.3, 'Tigrado'],
  ['Mel', 14, 27, 'Gato', 'Siberiano', 'Fêmea', 'Pequeno', 3.1, 'Creme'],
  ['Paçoca', 4, 28, 'Gato', 'Scottish Fold', 'Macho', 'Médio', 5.6, 'Cinza'],
  ['Tobias', 2, 34, 'Cachorro', 'Golden Retriever', 'Macho', 'Grande', 33, 'Dourado'],
  ['Olívia', 9, 29, 'Gato', 'Sem raça definida', 'Fêmea', 'Médio', 4.2, 'Branco e preto'],
];
const services = [
  ['Banho e escovação', 60],
  ['Banho e tosa higiênica', 75],
  ['Banho e hidratação', 60],
  ['Tosa na tesoura', 75],
  ['Banho para filhotes', 45],
  ['Banho tranquilo para gatos', 60],
  ['Escovação e remoção de subpelo', 45],
  ['Corte de unhas', 15],
  ['Tosa na máquina', 45],
  ['Banho e tosa completa', 90],
  ['Escovação de dentes', 15],
  ['Banho de verão', 45],
];
const experiences = [
  [
    'Feliz',
    'A escovação foi a parte favorita da visita. Ainda sobrou tempo para um carinho na saída!',
  ],
  [
    'Relaxado',
    'Fizemos pausas curtas durante o atendimento. No final, quase dormiu no colo da equipe.',
  ],
  [
    'Curioso e cheio de energia',
    'Quis conhecer cada cantinho antes de começar. Adorou os elogios e posou para a foto!',
  ],
  [
    'Brincalhão',
    'Teve festa na chegada e muita brincadeira no fim. Hoje o brinquedo favorito foi a bolinha.',
  ],
  [
    'Tímido',
    'Respeitamos o tempo de adaptação. Aos poucos ganhou confiança e aceitou muito bem os cuidados.',
  ],
  [
    'Agitado',
    'Dividimos o atendimento em etapas curtas e reservamos um tempo para descansar entre elas.',
  ],
  [
    'Só queria colo',
    'Hoje teve direito a uma dose extra de colo e muito carinho. Saiu com a pelagem bem macia.',
  ],
  [null, 'Foi um prazer receber essa visita. Até o próximo encontro!'],
];

async function photo(index) {
  const path = folder + '/' + index + '.jpg';
  if (!existsSync(path)) {
    const url =
      'https://images.unsplash.com/photo-' +
      images[index] +
      '?w=820&h=900&fit=crop&crop=entropy&q=77&fm=jpg';
    const result = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!result.ok || result.headers.get('content-type') !== 'image/jpeg')
      throw new Error('Foto indisponível: ' + index);
    writeFileSync(path, Buffer.from(await result.arrayBuffer()), { flag: 'wx' });
  }
  const bytes = readFileSync(path);
  if (bytes.length > 310000 || bytes.readUInt16BE(0) !== 0xffd8)
    throw new Error('Foto fora do padrão: ' + index);
  return 'data:image/jpeg;base64,' + bytes.toString('base64');
}

async function seed() {
  const sql = neon(process.env.DATABASE_URL);
  const [status] =
    await sql`SELECT EXISTS(SELECT FROM lojas WHERE slug=${slug}) AS existe, EXISTS(SELECT FROM identidades WHERE email LIKE ${'%' + domain}) AS conflito`;
  if (status.existe || status.conflito || existsSync(location))
    throw new Error('A demonstração já existe ou há dados reservados. Nada foi alterado.');
  if (JSON.parse(process.env.WHATSAPP_LOJAS || '{}')[slug])
    throw new Error('Use uma loja sem integração do WhatsApp.');
  mkdirSync(folder, { recursive: true });
  const photos = {};
  for (const id of Object.keys(images)) photos[id] = await photo(id);
  const users = people.map((nome, i) => {
    const password = randomBytes(12).toString('base64url');
    return {
      id: randomUUID(),
      nome,
      perfil: i ? 'tutor' : 'admin',
      email: (i > 1 ? 'tutor' + i : i ? 'tutor' : 'admin') + domain,
      whatsapp: '551090000' + String(i + 1).padStart(4, '0'),
      avisos: i > 0 && i % 4 !== 0,
      promocoes: i % 3 === 1,
      password,
      hash: createHash('sha256').update(password).digest('hex'),
    };
  });
  const accounts = users.map(({ password, ...u }) => u);
  const animals = pets.map(([nome, owner, image, especie, raca, sexo, porte, peso, cor], i) => ({
    id: randomUUID(),
    nome,
    tutor_id: users[owner].id,
    foto: photos[image],
    especie,
    raca,
    sexo,
    porte,
    peso,
    cor,
    meses: [3, 10].includes(image) ? 6 : i === 23 ? null : 14 + ((7 * i) % 122),
    castrado: i % 5 === 0 ? null : i % 3 !== 0,
    alergias: i % 7 === 3 ? 'Sensibilidade a perfumes. Usar produtos sem fragrância.' : '',
    observacoes: i % 3 === 0 ? 'Prefere secagem em velocidade baixa.' : '',
  }));
  const catalog = services.map(([nome, minutos], i) => ({
    id: randomUUID(),
    nome,
    minutos,
    ativo: i !== services.length - 1,
  }));
  const bookings = [],
    reports = [];
  function book(day, hour, pet, estado, kind, experience) {
    const animal = animals[pet],
      service = catalog[kind],
      id = randomUUID();
    bookings.push({ id, pet_id: animal.id, servico_id: service.id, day, hour, estado });
    if (experience === undefined) return;
    const [humor, observacoes] = experiences[experience];
    const bath = service.nome.startsWith('Banho');
    const extra = pet === 0 ? [photos[12], photos[19]] : pet === 4 ? [photos[5]] : [];
    reports.push({
      appointment: id,
      extra,
      humor,
      observacoes,
      estrelas: experience === 5 ? 3 : experience === 4 ? 4 : 5,
      banho: bath ? 5 : null,
      secagem: bath ? (pet % 4 ? 5 : 4) : null,
      escovacao: [0, 2, 5, 6, 9].includes(kind) ? (pet % 3 ? 5 : 4) : null,
      tosa: [1, 3, 8, 9].includes(kind) ? 5 : null,
    });
  }
  function serviceFor(i) {
    if (i === 0) return 9;
    if (animals[i].especie === 'Gato') return i % 2 ? 5 : 6;
    if (animals[i].meses < 12) return 4;
    return [0, 1, 2, 9, 0, 3, 2, 1, 0][i % 9];
  }
  const times = ['08:00', '09:30', '11:00', '13:30', '15:00', '16:30'];
  for (let day = -6; day < 0; day++) {
    for (let i = 0; i < 5; i++) {
      const pet = (5 * (-day - 1) + 4 - i) % animals.length;
      const pending = day === -1 && i < 2;
      book(
        day,
        times[i + 1],
        pet,
        'concluido',
        serviceFor(pet),
        pending ? undefined : (pet + 2) % experiences.length,
      );
    }
  }
  for (let day = 0; day <= 7; day++) {
    for (let i = 0; i < 4; i++) {
      const pet = (day * 4 + i) % animals.length;
      book(day, times[[0, 1, 3, 5][i]], pet, i === 1 ? 'agendado' : 'confirmado', serviceFor(pet));
    }
    if (day % 2 === 0) book(day, times[2], (day + 5) % animals.length, 'cancelado', 7);
  }
  const base = users[0];
  const batch = [
    sql`INSERT INTO lojas(slug,nome,configurada,cores,fundo_menu,fundo_paineis,dias,abertura,fechamento,responsavel_nome,responsavel_email,responsavel_whatsapp)
   VALUES(${slug},${name},true,ARRAY['#993957','#ffd8b3','#ef8255','#fff6ee','#412938'],1,0,ARRAY[0,1,2,3,4,5,6],'08:00','18:00',${base.nome},${base.email},${base.whatsapp})`,
    sql`INSERT INTO identidades(email,senha_hash)
   SELECT email,crypt(hash,gen_salt('bf',10)) FROM jsonb_to_recordset(${JSON.stringify(accounts)}::jsonb) AS v(email text,hash text)`,
    sql`INSERT INTO usuarios(id,loja,perfil,nome,email,whatsapp,avisos,promocoes)
   SELECT id,${slug},perfil,nome,email,whatsapp,avisos,promocoes FROM jsonb_to_recordset(${JSON.stringify(accounts)}::jsonb) AS v(id uuid,perfil text,nome text,email text,whatsapp text,avisos boolean,promocoes boolean)`,
    sql`INSERT INTO servicos(id,loja,nome,minutos,ativo)
   SELECT id,${slug},nome,minutos,ativo FROM jsonb_to_recordset(${JSON.stringify(catalog)}::jsonb) AS v(id uuid,nome text,minutos int,ativo boolean)`,
    sql`INSERT INTO pets(id,loja,tutor_id,nome,foto,especie,raca,sexo,porte,peso,cor,nascimento,castrado,alergias,observacoes)
   SELECT id,${slug},tutor_id,nome,foto,especie,raca,sexo,porte,peso,cor,(now() AT TIME ZONE 'America/Sao_Paulo')::date - meses*interval '1 month',castrado,alergias,observacoes FROM jsonb_to_recordset(${JSON.stringify(animals)}::jsonb) AS v(id uuid,tutor_id uuid,nome text,foto text,especie text,raca text,sexo text,porte text,peso numeric,cor text,meses int,castrado boolean,alergias text,observacoes text)`,
    sql`INSERT INTO agendamentos(id,loja,pet_id,servico_id,servico,inicio,fim,estado)
   SELECT v.id,${slug},v.pet_id,s.id,s.nome,t.inicio,t.inicio+s.minutos*interval '1 minute',v.estado FROM jsonb_to_recordset(${JSON.stringify(bookings)}::jsonb) AS v(id uuid,pet_id uuid,servico_id uuid,day int,hour time,estado text)
    JOIN servicos s ON s.loja=${slug} AND s.id=v.servico_id
    CROSS JOIN LATERAL (SELECT ((now() AT TIME ZONE 'America/Sao_Paulo')::date+v.day+v.hour) AT TIME ZONE 'America/Sao_Paulo' AS inicio) t`,
    sql`INSERT INTO boletins(loja,agendamento_id,estrelas,banho,secagem,escovacao,tosa,humor,observacoes,fotos,criado_em)
   SELECT ${slug},v.appointment,v.estrelas,v.banho,v.secagem,v.escovacao,v.tosa,v.humor,v.observacoes,ARRAY[p.foto]||v.extra,a.fim FROM jsonb_to_recordset(${JSON.stringify(reports)}::jsonb) AS v(appointment uuid,extra text[],estrelas int,banho int,secagem int,escovacao int,tosa int,humor text,observacoes text)
    JOIN agendamentos a ON a.id=v.appointment AND a.loja=${slug} JOIN pets p ON p.id=a.pet_id`,
    sql`INSERT INTO mensagens(loja,usuario_id,tipo,texto,estado)
   SELECT loja,id,'aviso','Bem-vindos ao Clube Pitanga! Traga a coleira do seu pet para o próximo atendimento.','ignorada' FROM usuarios WHERE loja=${slug} AND avisos
   UNION ALL SELECT loja,id,'promocao','Semana do carinho! O banho inclui uma hidratação especial para o seu pet.','ignorada' FROM usuarios WHERE loja=${slug} AND promocoes`,
  ];
  await sql.transaction(batch);
  const access = users.map((u, i) =>
    [
      i ? 'Tutor · ' + u.nome : 'Administrador · ' + u.nome,
      'http://localhost:8788/' + slug + (i ? '' : '/admin'),
      u.email,
      u.password,
    ].join('\n'),
  );
  writeFileSync(
    location,
    'PetFeito · Acessos fictícios do Clube Pitanga\nGuarde este arquivo localmente. Use apenas para testes.\n\n' +
      access.join('\n\n') +
      '\n',
    { flag: 'wx', mode: 0o600 },
  );
  console.log({
    slug,
    users: accounts.length,
    pets: animals.length,
    services: catalog.length,
    appointments: bookings.length,
    reports: reports.length,
    access: location,
  });
}
seed().catch((e) => {
  console.error(e.code || 'Erro', e.message.slice(0, 140));
  process.exitCode = 1;
});
