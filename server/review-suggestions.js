import { check } from './shared.js';

// Expressões do PostgreSQL sobre texto em minúsculas, sem acentos.
// Buscamos situações específicas, pois uma menção ao serviço também pode ser um elogio.
const themes = [
  {
    id: 'espera',
    titulo: 'Reduzir o tempo de espera',
    acao: 'Por uma semana, compare os horários previstos com os de início e entrega. Reserve uma folga nos horários em que os atrasos se repetirem.',
    pattern: String.raw`\m(atras(o|os|ou|aram|ad[ao]s?)|demor(ou|aram|ad[ao]s?)|esperei|esperamos (muito|mais|por|[0-9]+)|tive que esperar|precisei esperar|muita demora|demora (no|na|para|pra|excessiva)|espera (longa|demorada)|fora do horario)\M`,
  },
  {
    id: 'aviso',
    titulo: 'Combinar o aviso de retirada',
    acao: 'Na chegada, combine quando avisar o tutor. Defina quem vai enviar a previsão de retirada e atualizar o horário se houver atraso.',
    pattern: String.raw`\m(sem aviso|sem avisar|nao (me |nos )?avis(ou|aram)|ninguem (me )?avisou|precisei ligar|tive que ligar|faltou (um )?aviso|aviso [^.!?]{0,50}(ajudaria|seria bom|faria diferenca)|gostaria (de |que )?[^.!?]{0,18}avis[a-z]*|poderiam (me )?avisar|avis(em|ar) quando (estiver|ficar)|faltou avisar)\M`,
  },
  {
    id: 'escovacao',
    titulo: 'Conferir a escovação na entrega',
    acao: 'Combine o resultado esperado com o tutor e inclua uma conferência da pelagem antes da entrega. Explique se alguma área ficou pendente.',
    pattern: String.raw`\m(escovacao (melhor|ruim|incompleta|mal feita)|mal escovad[oa]|(faltou|falta de|melhorar) (uma |a )?escovacao|voltou (com nos|embolad[oa])|pel[oa]s? (embolad[oa]s?|com nos))\M`,
  },
  {
    id: 'tosa',
    titulo: 'Alinhar o corte antes da tosa',
    acao: 'Confirme o comprimento e as áreas de acabamento com uma foto de referência. Confira o resultado com o tutor na retirada.',
    pattern: String.raw`\m((tosa|corte|acabamento|pelo) [^.!?]{0,20}(tort[ao]|curt[ao] demais|desigual|irregular|mal feit[ao]|ruim|diferente do combinado)|cort(ou|aram) demais|nao gostei d[ao] (tosa|corte|acabamento)|tosa (muito curta|incompleta))\M`,
  },
  {
    id: 'perfume',
    titulo: 'Confirmar a preferência de perfume',
    acao: 'Pergunte se o tutor prefere pouco perfume ou nenhum. Anote a preferência na ficha do pet para as próximas visitas.',
    pattern: String.raw`\m(menos perfume|excesso de perfume|muito perfume|perfume demais|(cheiro|perfume) (muito |bem )?forte|pref(ir[oa]|eria) sem perfume|pedi sem perfume)\M`,
  },
  {
    id: 'atencao',
    titulo: 'Melhorar a recepção dos tutores',
    acao: 'Combine com a equipe uma rotina de recepção. Ouça o pedido, confirme o serviço e pergunte se há algum cuidado especial para aquela visita.',
    pattern: String.raw`\m(grosseir[oa]s?|mal atendid[oa]|falta de (atencao|educacao|simpatia)|atendimento (ruim|frio|pessimo)|desatencios[ao]s?|ninguem (me )?atendeu)\M`,
  },
  {
    id: 'secagem',
    titulo: 'Revisar a secagem',
    acao: 'Inclua uma checagem da pelagem no fim do banho e confirme se o tempo reservado para a secagem foi suficiente.',
    pattern: String.raw`\m((voltou|veio|saiu|chegou) (ainda |meio )?(molhad[oa]|umid[oa])|secagem (incompleta|ruim)|mal sec[oa]|nao secaram)\M`,
  },
];

const ratings = [
  {
    id: 'atendimento',
    titulo: 'Revisar o atendimento da equipe',
    acao: 'Confira as visitas com até 3 estrelas em atendimento. Converse com a equipe sobre a recepção, as atualizações ao tutor e a entrega.',
  },
  {
    id: 'servico',
    titulo: 'Revisar a qualidade do serviço',
    acao: 'Confira as visitas com até 3 estrelas em serviço. Compare o pedido do tutor com o resultado entregue e escolha uma etapa para revisar.',
  },
];

function normalized(sql) {
  const negated = String.raw`\m(sem|nao|nenhum|nem)( (tive|houve|teve|ha|foi|estava|ficou|muito|precisei|de|qualquer|nada|deu|mais|nenhum|nem|um|que|uma|muita)){0,4} (atras[ao][a-z]*|demor[a-z]*|esperei|esperar|espera|perfume (muito )?forte|cheiro (muito )?forte|mal atendid[oa]|grosseir[ao]s?|precisei ligar|tive que ligar)\M`;
  return sql`regexp_replace(lower(regexp_replace(normalize(v.comentario,NFD),'[\u0300-\u036f]', '', 'g')), ${negated}, '', 'g')`;
}

// O botão de cada sugestão usa o mesmo critério da contagem, inclusive na busca paginada.
export function reviewFilter(sql, id) {
  if (!id) return sql``;
  if (id === 'atendimento') return sql`AND v.atendimento<=3`;
  if (id === 'servico') return sql`AND v.servico<=3`;
  const theme = themes.find((t) => t.id === id);
  check(theme, 'Tema de avaliação inválido.');
  return sql`AND ${normalized(sql)} ~ ${theme.pattern}`;
}

export function topicCounts(sql, filtered) {
  const patterns = themes
    .map((t) => sql`(${t.id}::text,${t.pattern}::text)`)
    .reduce((a, b) => sql`${a},${b}`);
  return sql`WITH comentarios AS MATERIALIZED (
    SELECT v.tutor_id,least(v.atendimento,v.servico) AS nota,${normalized(sql)} AS texto
    ${filtered} AND v.comentario<>''
  )
  SELECT tema.id,count(*)::int AS total,count(DISTINCT c.tutor_id)::int AS tutores,
    count(*) FILTER(WHERE c.nota<=3)::int AS baixas
  FROM comentarios c JOIN (VALUES ${patterns}) AS tema(id,expressao) ON c.texto ~ tema.expressao
  GROUP BY tema.id`;
}

export function suggestions(stats, counts) {
  // Priorize relatos de tutores diferentes e visitas com alguma nota baixa.
  if (counts.length) {
    return counts
      .sort(
        (a, b) =>
          b.tutores + b.baixas - (a.tutores + a.baixas) ||
          b.total - a.total ||
          a.id.localeCompare(b.id),
      )
      .slice(0, 3)
      .map((row) => {
        const { titulo, acao } = themes.find((t) => t.id === row.id);
        return { ...row, titulo, acao };
      });
  }
  // Uma nota isolada não revela a causa.
  return ratings
    .map((r) => {
      const bars = r.id === 'atendimento' ? stats.dist_atendimento : stats.dist_servico;
      return { ...r, total: bars[2] + bars[3] + bars[4] };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
}
