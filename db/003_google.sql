BEGIN;
ALTER TABLE usuarios ADD COLUMN google_sub text,
  ALTER COLUMN senha_hash DROP NOT NULL,
  ADD CONSTRAINT usuarios_identidade CHECK (senha_hash IS NOT NULL OR google_sub IS NOT NULL),
  ADD CONSTRAINT usuarios_google_loja UNIQUE (loja, google_sub);
COMMIT;
