BEGIN;

-- Uma autorização por navegador e loja. O canal de e-mail é por tutor.
CREATE TABLE notificacoes_destinos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL,
  usuario_id uuid NOT NULL,
  endpoint text CHECK (length(endpoint) BETWEEN 12 AND 2000),
  p256dh text,
  auth text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  ultimo_teste timestamptz,
  FOREIGN KEY (loja,usuario_id) REFERENCES usuarios(loja,id) ON DELETE CASCADE,
  UNIQUE (loja,endpoint),
  CHECK ((endpoint IS NULL AND p256dh IS NULL AND auth IS NULL)
    OR (endpoint IS NOT NULL AND p256dh IS NOT NULL AND auth IS NOT NULL))
);
CREATE UNIQUE INDEX notificacoes_email ON notificacoes_destinos(loja,usuario_id)
  WHERE endpoint IS NULL;
CREATE INDEX notificacoes_tutor ON notificacoes_destinos(loja,usuario_id);

CREATE TABLE notificacoes_envios (
  mensagem_id uuid REFERENCES mensagens(id) ON DELETE CASCADE,
  destino_id uuid REFERENCES notificacoes_destinos(id) ON DELETE CASCADE,
  estado text NOT NULL CHECK (estado IN ('processando','aceita','falha')),
  tentativas smallint NOT NULL DEFAULT 1,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(mensagem_id,destino_id)
);
CREATE INDEX notificacoes_horario ON mensagens(enviar_em)
  WHERE agendamento_id IS NOT NULL AND tipo IN ('confirmacao','lembrete');

COMMIT;
