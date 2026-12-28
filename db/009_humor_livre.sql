BEGIN;

-- Mantém os humores antigos e permite descrições curtas nos novos boletins.
ALTER TABLE boletins
  DROP CONSTRAINT boletins_humor_check,
  ADD CONSTRAINT boletins_humor_check CHECK (
    char_length(btrim(humor)) BETWEEN 1 AND 40 AND humor !~ '[[:cntrl:]]'
  );

COMMIT;
