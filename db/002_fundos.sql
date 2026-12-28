ALTER TABLE lojas
  ADD COLUMN IF NOT EXISTS fundo_menu smallint NOT NULL DEFAULT 0
    CHECK (fundo_menu BETWEEN 0 AND cardinality(cores)),
  ADD COLUMN IF NOT EXISTS fundo_paineis smallint NOT NULL DEFAULT 0
    CHECK (fundo_paineis BETWEEN 0 AND cardinality(cores));
