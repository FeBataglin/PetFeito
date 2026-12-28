import { adminOnly, check, date, image, json, text, uuid } from './shared';
import { deliverNew } from '../worker/whatsapp.mjs';
import { contact } from './auth';

export async function savePet({ sql, slug, user, body }) {
  const tutor = user.perfil === 'admin' ? uuid(body.tutor_id) : user.id;
  const birth = body.nascimento ? date(body.nascimento) : null;
  check(!birth || birth <= new Date().toISOString().slice(0, 10), 'Nascimento futuro.');
  const weight = body.peso || null;
  check(
    weight === null || (Number.isFinite(weight) && weight >= 0.01 && weight < 10000),
    'Peso inválido.',
  );
  const neutered = typeof body.castrado === 'boolean' ? body.castrado : null;
  const photo = body.novaFoto ? image(body.novaFoto) : null;
  const id = body.id ? uuid(body.id) : crypto.randomUUID();
  const [pet] = await sql`
    INSERT INTO pets (id,loja,tutor_id,nome,especie,raca,nascimento,sexo,peso,cor,porte,castrado,alergias,observacoes,foto)
    SELECT ${id},${slug},u.id,${text(body.nome)},${text(body.especie)},${text(body.raca, 80, false)},${birth},
      ${text(body.sexo, 30, false)},${weight},${text(body.cor, 60, false)},${text(body.porte, 30, false)},
      ${neutered},${text(body.alergias, 500, false)},${text(body.observacoes, 1000, false)},${photo}
    FROM usuarios u WHERE u.loja=${slug} AND u.id=${tutor} AND u.perfil='tutor' AND u.ativo FOR SHARE OF u
    ON CONFLICT (id) DO UPDATE SET nome=excluded.nome, especie=excluded.especie, raca=excluded.raca,
      nascimento=excluded.nascimento, sexo=excluded.sexo, peso=excluded.peso, cor=excluded.cor,
      porte=excluded.porte,castrado=excluded.castrado,alergias=excluded.alergias,
      observacoes=excluded.observacoes,foto=coalesce(excluded.foto,pets.foto),atualizado_em=now()
    WHERE pets.tutor_id=excluded.tutor_id AND pets.loja=excluded.loja AND pets.ativo
    RETURNING id`;
  check(pet, 'Confira o pet e o tutor selecionado.', 403);
  return json(pet);
}

export async function preferences({ sql, user, body }) {
  await sql`UPDATE usuarios SET nome=${text(body.nome)}, whatsapp=${contact(body)},
    avisos=${user.perfil === 'tutor' && body.avisos === true},promocoes=${user.perfil === 'tutor' && body.promocoes === true} WHERE id=${user.id}`;
  return json({ ok: true });
}

export async function saveService({ sql, slug, user, body }) {
  adminOnly(user);
  check(
    Number.isInteger(body.minutos) && body.minutos >= 5 && body.minutos <= 720,
    'Duração inválida.',
  );
  const [service] = await sql`
    INSERT INTO servicos (id,loja,nome,minutos,ativo)
    VALUES (${body.id ? uuid(body.id) : crypto.randomUUID()},${slug},${text(body.nome)},${body.minutos},${body.ativo !== false})
    ON CONFLICT (id) DO UPDATE SET nome=excluded.nome,minutos=excluded.minutos,ativo=excluded.ativo
    WHERE servicos.loja=excluded.loja RETURNING id`;
  check(service, 'Serviço indisponível.', 403);
  return json(service);
}

export async function configure({ sql, slug, user, body }) {
  adminOnly(user);
  const { cores, abertura, fechamento, dias, fundo_menu = 0, fundo_paineis = 0 } = body;
  check(
    Array.isArray(cores) &&
      cores.length >= 3 &&
      cores.length <= 5 &&
      cores.every((c) => /^#[0-9a-f]{6}$/i.test(c)),
    'Escolha entre três e cinco cores.',
  );
  check(
    [fundo_menu, fundo_paineis].every(
      (value) => Number.isInteger(value) && value >= 0 && value <= cores.length,
    ),
    'Escolha uma cor da paleta para cada fundo.',
  );
  check(
    [abertura, fechamento].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) &&
      abertura < fechamento,
    'Confira o horário de funcionamento.',
  );
  check(
    Array.isArray(dias) &&
      dias.length &&
      dias.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    'Selecione os dias de funcionamento.',
  );
  await sql`UPDATE lojas SET configurada=true,nome=${text(body.nome, 60)},cores=${cores}::text[],logo=${body.logo ? image(body.logo) : null},
    fundo_menu=${fundo_menu}, fundo_paineis=${fundo_paineis}, abertura=${abertura},fechamento=${fechamento},dias=${dias}::int[] WHERE slug=${slug}`;
  return json({ ok: true });
}

export async function broadcast(ctx) {
  const { sql, slug, user, body } = ctx;
  adminOnly(user);
  const { tipo, todos } = body;
  check(['aviso', 'promocao'].includes(tipo) && typeof todos === 'boolean');
  const ids = todos ? [] : body.ids.map(uuid);
  check(todos || ids.length > 0, 'Selecione pelo menos um tutor.');
  const [result] = await sql`WITH fila AS (
    INSERT INTO mensagens (loja,usuario_id,tipo,texto)
    SELECT loja,id,${tipo},${text(body.texto, 450)} FROM usuarios
    WHERE loja=${slug} AND perfil='tutor' AND ativo AND (${todos} OR id=ANY(${ids}::uuid[]))
      AND CASE WHEN ${tipo}::text='promocao' THEN promocoes ELSE avisos END
    RETURNING id
  ) SELECT count(*)::int AS quantidade, ARRAY(SELECT id FROM fila LIMIT 10) AS envios FROM fila`;
  check(result.quantidade, 'Nenhum tutor selecionado autorizou este tipo de mensagem.');
  const sending = deliverNew(ctx, result.envios);
  // Para um único tutor, o painel já pode mostrar a resposta da Meta ao atualizar.
  if (result.quantidade === 1) await sending;
  return json({ quantidade: result.quantidade });
}
