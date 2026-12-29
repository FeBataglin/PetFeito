BEGIN;

-- O master é independente da identidade compartilhada entre lojas.
CREATE TABLE recuperacoes_senha (
  email text NOT NULL,
  master boolean NOT NULL,
  perfil text NOT NULL,
  loja text,
  usuario_id uuid,
  token_hash text NOT NULL UNIQUE,
  solicitado_em timestamptz NOT NULL DEFAULT now(),
  expira timestamptz NOT NULL DEFAULT now() + interval '30 minutes',
  PRIMARY KEY (email, master),
  FOREIGN KEY (loja, usuario_id) REFERENCES usuarios(loja, id) ON DELETE CASCADE,
  CHECK (
    (master AND perfil='master' AND loja IS NULL AND usuario_id IS NULL)
    OR (NOT master AND perfil IN ('admin','tutor') AND loja IS NOT NULL AND usuario_id IS NOT NULL)
  )
);
CREATE INDEX recuperacoes_expiram ON recuperacoes_senha(expira);

CREATE TABLE limites_recuperacao (
  origem_hash text PRIMARY KEY,
  tentativas integer NOT NULL DEFAULT 1,
  expira timestamptz NOT NULL DEFAULT now() + interval '15 minutes'
);
CREATE INDEX limites_recuperacao_expiram ON limites_recuperacao(expira);

COMMIT;
