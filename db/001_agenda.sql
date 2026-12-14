BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE profissionais (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome text NOT NULL
);

CREATE TABLE tutores (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome text NOT NULL
);

CREATE TABLE pets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tutor_id bigint NOT NULL REFERENCES tutores,
  nome text NOT NULL
);

CREATE TABLE agendamentos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pet_id bigint NOT NULL REFERENCES pets,
  profissional_id bigint NOT NULL REFERENCES profissionais,
  servico text NOT NULL,
  inicio timestamptz NOT NULL,
  fim timestamptz NOT NULL,
  cancelado boolean NOT NULL DEFAULT false,
  CHECK (fim > inicio),
  EXCLUDE USING gist (
    profissional_id WITH =,
    tstzrange(inicio, fim, '[)') WITH &&
  ) WHERE (NOT cancelado)
);

COMMIT;
