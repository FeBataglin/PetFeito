BEGIN;

ALTER TABLE lojas ADD COLUMN criterios_boletim text[] NOT NULL
  DEFAULT ARRAY['Comportamento','Banho','Secagem','Escovação','Tosa']
  CHECK (cardinality(criterios_boletim) BETWEEN 1 AND 8);
ALTER TABLE servicos ADD COLUMN criterios_boletim text[]
  CHECK (cardinality(criterios_boletim) BETWEEN 1 AND 8);

-- Os boletins por visita continuam vinculados ao agendamento original.
ALTER TABLE boletins
  ALTER COLUMN agendamento_id DROP NOT NULL,
  ALTER COLUMN estrelas DROP NOT NULL,
  ADD COLUMN pet_id uuid,
  ADD COLUMN mes date,
  ADD COLUMN notas jsonb,
  ADD COLUMN lembrete text CHECK (length(lembrete) BETWEEN 1 AND 350),
  ADD UNIQUE (loja,id),
  ADD FOREIGN KEY (loja,pet_id) REFERENCES pets(loja,id),
  ADD UNIQUE (loja,pet_id,mes),
  ADD CHECK (
    (agendamento_id IS NOT NULL AND estrelas IS NOT NULL AND pet_id IS NULL AND mes IS NULL AND notas IS NULL)
    OR (agendamento_id IS NULL AND pet_id IS NOT NULL AND mes IS NOT NULL AND extract(day FROM mes)=1
        AND notas IS NOT NULL AND jsonb_typeof(notas)='array' AND jsonb_array_length(notas) BETWEEN 1 AND 8)
  );
ALTER TABLE mensagens ADD COLUMN boletim_id uuid UNIQUE,
  ADD FOREIGN KEY (loja,boletim_id) REFERENCES boletins(loja,id),
  ADD CHECK (boletim_id IS NULL OR (tipo='boletim' AND agendamento_id IS NULL));

CREATE TABLE avaliacoes (
  loja text NOT NULL,
  agendamento_id uuid PRIMARY KEY,
  tutor_id uuid NOT NULL,
  atendimento smallint NOT NULL CHECK (atendimento BETWEEN 1 AND 5),
  servico smallint NOT NULL CHECK (servico BETWEEN 1 AND 5),
  comentario text NOT NULL DEFAULT '' CHECK (length(comentario)<=1000),
  criado_em timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (loja,agendamento_id) REFERENCES agendamentos(loja,id),
  FOREIGN KEY (loja,tutor_id) REFERENCES usuarios(loja,id)
);
CREATE INDEX avaliacoes_loja ON avaliacoes(loja,criado_em DESC);
CREATE INDEX visitas_concluidas ON agendamentos(loja,pet_id,inicio) WHERE estado='concluido';
COMMIT;
