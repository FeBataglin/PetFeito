import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neon } from '@neondatabase/serverless';
import { reviewFilter, suggestions, topicCounts } from '../server/review-suggestions.js';

const stats = { dist_atendimento: [6, 1, 0, 0, 0], dist_servico: [4, 3, 0, 0, 0] };

test('Sem tema, destaca apenas dimensões com notas até 3', () => {
  assert.deepEqual(suggestions(stats, []), []);
  const result = suggestions({ ...stats, dist_servico: [0, 0, 2, 1, 1] }, []);
  assert.deepEqual(
    result.map((r) => [r.id, r.total]),
    [['servico', 4]],
  );
});

test('Prioriza tutores distintos e notas baixas, limitando a três sugestões', () => {
  const topics = suggestions(stats, [
    { id: 'tosa', total: 5, tutores: 1, baixas: 0 },
    { id: 'secagem', total: 3, tutores: 2, baixas: 2 },
    { id: 'espera', total: 4, tutores: 3, baixas: 0 },
    { id: 'perfume', total: 2, tutores: 2, baixas: 0 },
  ]);
  assert.deepEqual(
    topics.map((t) => t.id),
    ['secagem', 'espera', 'perfume'],
  );
});

test(
  'Temas e filtros usam os mesmos relatos, mesmo com acentos e negações',
  { skip: !process.env.DATABASE_URL },
  async () => {
    const sql = neon(process.env.DATABASE_URL);
    const from = sql`FROM (VALUES
    (1,1,3,5,'Houve atraso e precisei ligar para saber o horário.'),
    (2,1,4,5,'Esperei muito. Um aviso quando estiver quase pronto ajudaria.'),
    (3,2,5,5,'Não houve atraso e recebi um aviso quando estava pronto.'),
    (4,3,4,5,'Esperamos voltar em breve. Não demorou.'),
    (5,4,4,3,'Senti falta de uma escovação melhor e prefiro menos perfume.'),
    (6,5,5,5,'Sem atrasos, adorei a escovação e o perfume.'),
    (7,6,2,3,'Atendimento ruim, corte torto e saiu molhada.'),
    (8,7,3,3,''),
    (9,8,4,5,'Não precisei ligar, não tive que esperar.')
  ) v(id,tutor_id,atendimento,servico,comentario) WHERE true`;
    const expected = {
      espera: [1, 2],
      aviso: [1, 2],
      escovacao: [5],
      perfume: [5],
      atencao: [7],
      tosa: [7],
      secagem: [7],
    };
    const [counts, ...matches] = await sql.transaction([
      topicCounts(sql, from),
      ...Object.keys(expected).map(
        (k) => sql`SELECT v.id ${from} ${reviewFilter(sql, k)} ORDER BY v.id`,
      ),
    ]);
    assert.deepEqual(counts.map((t) => t.id).sort(), Object.keys(expected).sort());
    for (const [i, [key, ids]] of Object.entries(expected).entries()) {
      assert.deepEqual(
        matches[i].map((row) => row.id),
        ids,
        key,
      );
      assert.equal(counts.find((t) => t.id === key).total, ids.length);
    }
    assert.deepEqual(
      counts.find((t) => t.id === 'espera'),
      { id: 'espera', total: 2, tutores: 1, baixas: 1 },
    );
  },
);
