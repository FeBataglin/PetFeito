BEGIN;

CREATE TABLE identidades (
  email text PRIMARY KEY,
  senha_hash text,
  google_sub text UNIQUE,
  CHECK (senha_hash IS NOT NULL OR google_sub IS NOT NULL)
);

-- Se houver credenciais divergentes para o mesmo e-mail, a migração inteira é revertida.
INSERT INTO identidades (email,senha_hash,google_sub)
SELECT DISTINCT email,senha_hash,google_sub FROM usuarios;

ALTER TABLE usuarios
  ADD COLUMN ativo boolean NOT NULL DEFAULT true,
  ADD CONSTRAINT vinculo_identidade FOREIGN KEY (email) REFERENCES identidades(email),
  DROP CONSTRAINT usuarios_identidade;

ALTER TABLE lojas
  ADD COLUMN suspensa boolean NOT NULL DEFAULT false,
  ADD COLUMN configurada boolean NOT NULL DEFAULT false,
  ADD COLUMN responsavel_email text,
  ADD COLUMN responsavel_nome text,
  ADD COLUMN responsavel_whatsapp text;

UPDATE lojas l SET configurada=true, responsavel_email=u.email,
  responsavel_nome=u.nome, responsavel_whatsapp=u.whatsapp
FROM (SELECT DISTINCT ON (loja) * FROM usuarios WHERE perfil='admin' ORDER BY loja,criado_em,id) u
WHERE u.loja=l.slug;

CREATE TABLE convites_admin (
  loja text NOT NULL REFERENCES lojas,
  email text NOT NULL,
  nome text NOT NULL,
  whatsapp text NOT NULL,
  hash text NOT NULL UNIQUE,
  expira timestamptz NOT NULL DEFAULT now()+interval '48 hours',
  PRIMARY KEY (loja,email)
);

CREATE TABLE plataforma (
  unica boolean PRIMARY KEY DEFAULT true CHECK(unica),
  email text,
  senha_hash text,
  ativacao_hash text,
  expira timestamptz
);
INSERT INTO plataforma DEFAULT VALUES;

CREATE TABLE sessoes_master (
  hash text PRIMARY KEY,
  expira timestamptz NOT NULL DEFAULT now()+interval '12 hours'
);

-- Valida a credencial e consome o convite na mesma transação que cria o vínculo.
CREATE FUNCTION cadastrar_vinculo(
  p_loja text, p_email text, p_nome text, p_whatsapp text,
  p_senha text, p_google text, p_convite text, p_avisos boolean, p_promocoes boolean
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  destino lojas%ROWTYPE;
  pessoa identidades%ROWTYPE;
  vinculo uuid;
  cargo text := CASE WHEN p_convite IS NULL THEN 'tutor' ELSE 'admin' END;
BEGIN
  SELECT * INTO destino FROM lojas WHERE slug=p_loja AND NOT suspensa FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'loja' USING ERRCODE='PF001'; END IF;
  IF cargo='admin' THEN
    DELETE FROM convites_admin WHERE loja=p_loja AND email=p_email
      AND hash=p_convite AND expira>now();
    IF NOT FOUND THEN RAISE EXCEPTION 'convite' USING ERRCODE='PF002'; END IF;
  ELSIF NOT EXISTS (SELECT FROM usuarios WHERE loja=p_loja AND perfil='admin' AND ativo)
     OR EXISTS (SELECT FROM convites_admin WHERE loja=p_loja AND email=p_email) THEN
    RAISE EXCEPTION 'aguardando' USING ERRCODE='PF003';
  END IF;

  SELECT * INTO pessoa FROM identidades WHERE email=p_email FOR UPDATE;
  IF FOUND THEN
    IF p_google IS NULL OR p_google IS DISTINCT FROM pessoa.google_sub THEN
      IF p_senha IS NULL OR pessoa.senha_hash IS NULL OR
         crypt(p_senha,pessoa.senha_hash) IS DISTINCT FROM pessoa.senha_hash OR
         (p_google IS NOT NULL AND pessoa.google_sub IS NOT NULL) THEN
        RAISE EXCEPTION 'credencial' USING ERRCODE='PF004';
      END IF;
      IF p_google IS NOT NULL THEN
        UPDATE identidades SET google_sub=p_google WHERE email=p_email;
      END IF;
    END IF;
  ELSE
    INSERT INTO identidades(email,senha_hash,google_sub) VALUES
      (p_email,CASE WHEN p_senha IS NOT NULL THEN crypt(p_senha,gen_salt('bf',11)) END,p_google);
  END IF;

  INSERT INTO usuarios(loja,email,nome,whatsapp,perfil,avisos,promocoes)
  VALUES(p_loja,p_email,p_nome,p_whatsapp,cargo,cargo='tutor' AND p_avisos,cargo='tutor' AND p_promocoes)
  ON CONFLICT(loja,email) DO UPDATE SET ativo=true, nome=excluded.nome, whatsapp=excluded.whatsapp
  WHERE usuarios.perfil='admin' AND NOT usuarios.ativo AND excluded.perfil='admin'
  RETURNING id INTO vinculo;
  IF vinculo IS NULL THEN RAISE EXCEPTION 'vinculo' USING ERRCODE='PF005'; END IF;
  RETURN vinculo;
END;
$$;
COMMIT;
