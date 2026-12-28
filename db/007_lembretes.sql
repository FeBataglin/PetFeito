BEGIN;

-- A confirmação continua única. Os lembretes compartilham o modelo da Meta.
ALTER TABLE mensagens
  ADD COLUMN momento text NOT NULL DEFAULT ''
    CHECK (momento='' OR (tipo='lembrete' AND momento IN ('vespera','3h'))),
  ADD COLUMN expira_em timestamptz,
  DROP CONSTRAINT mensagens_agendamento_id_tipo_key,
  ADD UNIQUE (agendamento_id,tipo,momento),
  DROP CONSTRAINT mensagens_estado_check,
  ADD CHECK (estado IN ('pendente','processando','aceita','falha','ignorada','manual'));

CREATE FUNCTION plano_lembretes(p_inicio timestamptz, p_abertura time, p_fechamento time)
RETURNS TABLE(momento text, enviar_em timestamptz, expira_em timestamptz)
LANGUAGE sql STABLE AS $$
  WITH vespera AS (
    SELECT (p_inicio AT TIME ZONE 'America/Sao_Paulo')::date - 1 AS dia
  )
  SELECT 'vespera', greatest(dia + p_abertura,
    least(dia + time '17:00', dia + p_fechamento - interval '30 minutes'))
      AT TIME ZONE 'America/Sao_Paulo',
    (dia + p_fechamento) AT TIME ZONE 'America/Sao_Paulo'
  FROM vespera
  UNION ALL
  -- Há tempo para as duas novas tentativas após limitação pela Meta.
  SELECT '3h', p_inicio - interval '3 hours', p_inicio - interval '2 hours 45 minutes'
$$;

-- Substitui apenas lembretes pendentes da regra antiga. Não repete envios aceitos.
WITH antigos AS (
  UPDATE mensagens SET estado='ignorada'
  WHERE tipo='lembrete' AND estado='pendente' AND momento=''
  RETURNING loja,usuario_id,agendamento_id,texto
)
INSERT INTO mensagens(loja,usuario_id,agendamento_id,tipo,texto,momento,enviar_em,expira_em)
SELECT m.loja,m.usuario_id,m.agendamento_id,'lembrete',m.texto,h.momento,h.enviar_em,h.expira_em
FROM antigos m JOIN agendamentos a ON a.id=m.agendamento_id AND a.loja=m.loja
JOIN lojas l ON l.slug=m.loja
CROSS JOIN LATERAL plano_lembretes(a.inicio,l.abertura,l.fechamento) h
WHERE a.estado IN ('agendado','confirmado') AND h.enviar_em>now()
ON CONFLICT DO NOTHING;

UPDATE mensagens m SET estado='ignorada' FROM agendamentos a
WHERE a.id=m.agendamento_id AND a.loja=m.loja AND m.tipo='confirmacao' AND m.estado='pendente'
  AND (a.inicio<=now() OR a.estado NOT IN ('agendado','confirmado'));

COMMIT;
