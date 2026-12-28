BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE lojas (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  nome text NOT NULL,
  logo text,
  cores text[] NOT NULL DEFAULT ARRAY['#15564b','#d9eee3','#eead65'],
  abertura time NOT NULL DEFAULT '08:00',
  fechamento time NOT NULL DEFAULT '18:00',
  dias integer[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6],
  convite_hash text,
  CHECK (abertura < fechamento),
  CHECK (cardinality(cores) BETWEEN 3 AND 5)
);

CREATE TABLE usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL REFERENCES lojas,
  nome text NOT NULL,
  email text NOT NULL,
  senha_hash text NOT NULL,
  whatsapp text NOT NULL CHECK (whatsapp ~ '^55[0-9]{10,11}$'),
  perfil text NOT NULL CHECK (perfil IN ('admin','tutor')),
  avisos boolean NOT NULL DEFAULT false,
  promocoes boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (loja, email),
  UNIQUE (loja, id)
);

CREATE TABLE sessoes (
  hash text PRIMARY KEY,
  usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE,
  expira timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE TABLE pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL,
  tutor_id uuid NOT NULL,
  nome text NOT NULL,
  especie text NOT NULL,
  raca text,
  nascimento date,
  sexo text,
  peso numeric(6,2) CHECK (peso > 0),
  cor text,
  porte text,
  castrado boolean,
  alergias text,
  observacoes text,
  foto text,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (loja, id),
  FOREIGN KEY (loja, tutor_id) REFERENCES usuarios (loja, id)
);
CREATE INDEX pets_tutor ON pets (loja, tutor_id);

CREATE TABLE servicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL REFERENCES lojas,
  nome text NOT NULL,
  minutos integer NOT NULL CHECK (minutos BETWEEN 5 AND 720),
  ativo boolean NOT NULL DEFAULT true,
  UNIQUE (loja, nome),
  UNIQUE (loja, id)
);

CREATE TABLE agendamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL,
  pet_id uuid NOT NULL,
  servico_id uuid NOT NULL,
  servico text NOT NULL,
  inicio timestamptz NOT NULL,
  fim timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'agendado'
    CHECK (estado IN ('agendado', 'confirmado', 'cancelado', 'concluido')),
  FOREIGN KEY (loja, pet_id) REFERENCES pets (loja, id),
  FOREIGN KEY (loja, servico_id) REFERENCES servicos (loja, id),
  UNIQUE (loja, id),
  CHECK (fim > inicio),
  EXCLUDE USING gist (
    loja WITH =,
    tstzrange(inicio, fim, '[)') WITH &&
  ) WHERE (estado <> 'cancelado')
);
CREATE INDEX agenda_data ON agendamentos (loja, inicio);

CREATE TABLE boletins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL,
  agendamento_id uuid NOT NULL UNIQUE,
  estrelas smallint NOT NULL CHECK (estrelas BETWEEN 1 AND 5),
  observacoes text NOT NULL,
  fotos text[] NOT NULL CHECK (cardinality(fotos) BETWEEN 1 AND 3),
  criado_em timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (loja, agendamento_id) REFERENCES agendamentos (loja, id)
);

CREATE TABLE mensagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja text NOT NULL,
  usuario_id uuid NOT NULL,
  agendamento_id uuid,
  tipo text NOT NULL CHECK (tipo IN ('confirmacao','lembrete','aviso','promocao','boletim')),
  texto text NOT NULL,
  enviar_em timestamptz NOT NULL DEFAULT now(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  estado text NOT NULL DEFAULT 'pendente'
    CHECK (estado IN ('pendente', 'processando', 'aceita', 'falha','ignorada')),
  tentativas integer NOT NULL DEFAULT 0,
  referencia text,
  FOREIGN KEY (loja, usuario_id) REFERENCES usuarios (loja, id),
  FOREIGN KEY (loja, agendamento_id) REFERENCES agendamentos (loja, id),
  UNIQUE (agendamento_id, tipo)
);
CREATE INDEX mensagens_fila ON mensagens (loja, enviar_em) WHERE estado = 'pendente';

INSERT INTO lojas (slug, nome) VALUES ('petfeito','PetFeito');
COMMIT;
