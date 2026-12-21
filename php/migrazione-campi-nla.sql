-- Eseguire una sola volta su lucisdb, dopo backup e con tutte le scritture ferme.
-- Questa migrazione richiede lo schema descritto nel README, senza trigger
-- o procedure che gestiscano campo_evento/valore_scheda.
-- MySQL esegue commit impliciti per ALTER TABLE: ripristinare il backup in caso di errore.

ALTER TABLE campo_evento DROP CHECK ck_campo_tipo_limiti,
  ADD CONSTRAINT ck_campo_tipo_limiti CHECK (
    (tipo IN ('A', 'N') AND minimo IS NOT NULL AND massimo IS NOT NULL AND minimo <= massimo)
    OR (tipo IN ('A', 'L') AND minimo IS NULL AND massimo IS NULL)
  );
ALTER TABLE valore_scheda DROP CHECK ck_valore_tipo,
  ADD CONSTRAINT ck_valore_tipo CHECK (
    (tipo IN ('A', 'N') AND valore_numerico IS NOT NULL AND id_opzione IS NULL)
    OR (tipo = 'L' AND valore_numerico IS NULL AND id_opzione IS NOT NULL)
    OR (tipo = 'A' AND valore_numerico IS NULL AND id_opzione IS NULL)
  );

-- I due aggiornamenti devono essere eseguiti nella stessa transazione e sessione.
SET FOREIGN_KEY_CHECKS = 0;
START TRANSACTION;
UPDATE campo_evento SET tipo = 'N' WHERE tipo = 'A';
UPDATE valore_scheda SET tipo = 'N' WHERE tipo = 'A';
COMMIT;
SET FOREIGN_KEY_CHECKS = 1;

ALTER TABLE campo_evento DROP CHECK ck_campo_tipo_limiti,
  ADD CONSTRAINT ck_campo_tipo_limiti CHECK (
    (tipo = 'N' AND minimo IS NOT NULL AND massimo IS NOT NULL AND minimo <= massimo)
    OR (tipo IN ('A', 'L') AND minimo IS NULL AND massimo IS NULL)
  );
ALTER TABLE valore_scheda DROP CHECK ck_valore_tipo,
  ADD CONSTRAINT ck_valore_tipo CHECK (
    (tipo = 'N' AND valore_numerico IS NOT NULL AND id_opzione IS NULL)
    OR (tipo = 'L' AND valore_numerico IS NULL AND id_opzione IS NOT NULL)
    OR (tipo = 'A' AND valore_numerico IS NULL AND id_opzione IS NULL)
  );
