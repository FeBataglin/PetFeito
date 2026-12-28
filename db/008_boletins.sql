BEGIN;

-- Critérios opcionais ficam em branco nos boletins antigos e nas etapas não realizadas.
ALTER TABLE boletins
  ADD COLUMN banho smallint CHECK (banho BETWEEN 1 AND 5),
  ADD COLUMN secagem smallint CHECK (secagem BETWEEN 1 AND 5),
  ADD COLUMN escovacao smallint CHECK (escovacao BETWEEN 1 AND 5),
  ADD COLUMN tosa smallint CHECK (tosa BETWEEN 1 AND 5),
  ADD COLUMN humor text CHECK (humor IN ('Feliz','Relaxado','Brincalhão','Tímido','Agitado'));

COMMIT;
