BEGIN;

-- O registro em mensagens é o comunicado visível no PetFeito. As cópias são opcionais.
ALTER TABLE mensagens DROP CONSTRAINT mensagens_estado_check,
  ADD CONSTRAINT mensagens_estado_check CHECK (
    estado IN ('pendente','processando','aceita','falha','ignorada','manual')
    OR (estado='publicada' AND tipo IN ('aviso','promocao'))
  );

CREATE TABLE comunicado_entregas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote uuid NOT NULL,
  mensagem_id uuid NOT NULL REFERENCES mensagens(id) ON DELETE CASCADE,
  canal text NOT NULL CHECK (canal IN ('push','email')),
  destino_id uuid REFERENCES notificacoes_destinos(id) ON DELETE SET NULL,
  estado text NOT NULL DEFAULT 'pendente'
    CHECK (estado IN ('pendente','processando','aceita','falha','ignorada')),
  tentativas smallint NOT NULL DEFAULT 0,
  proxima timestamptz NOT NULL DEFAULT now(),
  UNIQUE(mensagem_id,destino_id)
);
CREATE UNIQUE INDEX comunicado_email ON comunicado_entregas(mensagem_id) WHERE canal='email';
CREATE INDEX comunicado_fila ON comunicado_entregas(proxima,lote)
  WHERE estado IN ('pendente','processando');

COMMIT;
