-- phpMyAdmin SQL Dump
-- version 5.2.3deb1
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Creato il: Dic 29, 2026 alle 23:44
-- Versione del server: 8.4.13-0ubuntu0.26.04.1
-- Versione PHP: 8.5.4

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `lucisdb`
--

-- --------------------------------------------------------

--
-- Struttura della tabella `campo_evento`
--

CREATE TABLE `campo_evento` (
  `id_campo` int UNSIGNED NOT NULL,
  `id_evento` int UNSIGNED NOT NULL,
  `nome` varchar(100) NOT NULL,
  `tipo` char(1) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `minimo` int DEFAULT NULL,
  `massimo` int DEFAULT NULL,
  `posizione` int UNSIGNED NOT NULL DEFAULT '0'
) ;

-- --------------------------------------------------------

--
-- Struttura della tabella `completamento_gruppo`
--

CREATE TABLE `completamento_gruppo` (
  `id_completamento` bigint UNSIGNED NOT NULL,
  `id_scheda` bigint UNSIGNED NOT NULL,
  `id_gruppo` int DEFAULT NULL,
  `id_oggetto` int NOT NULL,
  `nomegruppo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `completamento` varchar(1024) COLLATE utf8mb4_unicode_ci NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `evento`
--

CREATE TABLE `evento` (
  `id_evento` int UNSIGNED NOT NULL,
  `nome` varchar(150) NOT NULL,
  `configurazione_bloccata` tinyint UNSIGNED NOT NULL DEFAULT '0',
  `id_gestore` int UNSIGNED NOT NULL,
  `status` enum('attivo','onhold') NOT NULL
) ;

-- --------------------------------------------------------

--
-- Struttura della tabella `gruppi_oggetti`
--

CREATE TABLE `gruppi_oggetti` (
  `id_gruppo` int NOT NULL,
  `id_evento` int UNSIGNED NOT NULL,
  `nomegruppo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `completamento` varchar(1024) COLLATE utf8mb4_unicode_ci NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `gruppi_oggetti_membri`
--

CREATE TABLE `gruppi_oggetti_membri` (
  `id_gruppo` int NOT NULL,
  `id_oggetto` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `messaggi`
--

CREATE TABLE `messaggi` (
  `id_messaggio` bigint NOT NULL,
  `id_scheda` bigint UNSIGNED NOT NULL,
  `id_evento` int NOT NULL,
  `nome_personaggio` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ora` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `destinatario` int NOT NULL,
  `testo` varchar(2048) COLLATE utf8mb4_unicode_ci NOT NULL,
  `id_scheda_mittente` bigint UNSIGNED GENERATED ALWAYS AS (nullif(`id_scheda`,0)) STORED
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `oggetto`
--

CREATE TABLE `oggetto` (
  `id_oggetto` int NOT NULL,
  `id_evento` int UNSIGNED NOT NULL,
  `barcode` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nomeoggetto` varchar(1024) COLLATE utf8mb4_unicode_ci NOT NULL,
  `descrizione` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `domanda` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `r1` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `r2` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `enigma` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `soluzione` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `premio` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `opzione_campo`
--

CREATE TABLE `opzione_campo` (
  `id_campo` int UNSIGNED NOT NULL,
  `id_opzione` int UNSIGNED NOT NULL,
  `tipo` char(1) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'L',
  `etichetta` varchar(150) NOT NULL,
  `posizione` int UNSIGNED NOT NULL DEFAULT '0'
) ;

-- --------------------------------------------------------

--
-- Struttura della tabella `opzione_oggetto`
--

CREATE TABLE `opzione_oggetto` (
  `id_opzione` int NOT NULL,
  `id_oggetto` int NOT NULL,
  `id_campo` int UNSIGNED NOT NULL,
  `valore` bigint NOT NULL,
  `testo_opzione` varchar(1024) COLLATE utf8mb4_unicode_ci NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `scansione`
--

CREATE TABLE `scansione` (
  `id_scheda` bigint UNSIGNED NOT NULL,
  `id_oggetto` int NOT NULL,
  `data_scansione` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `esito` json NOT NULL,
  `enigma_risolto` tinyint(1) NOT NULL DEFAULT '0',
  `premio_enigma` varchar(1024) COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struttura della tabella `scheda`
--

CREATE TABLE `scheda` (
  `id_scheda` bigint UNSIGNED NOT NULL,
  `id_evento` int UNSIGNED NOT NULL,
  `nome_personaggio` varchar(150) NOT NULL,
  `nome_giocatore` varchar(150) NOT NULL,
  `userid` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL,
  `password_hash` varbinary(255) NOT NULL,
  `push_token` varchar(512) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL
) ;

-- --------------------------------------------------------

--
-- Struttura della tabella `utente`
--

CREATE TABLE `utente` (
  `id_utente` int UNSIGNED NOT NULL,
  `userid` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL,
  `password_hash` varbinary(255) NOT NULL,
  `ruolo` enum('amministratore','gestore') NOT NULL
) ;

-- --------------------------------------------------------

--
-- Struttura della tabella `valore_scheda`
--

CREATE TABLE `valore_scheda` (
  `id_scheda` bigint UNSIGNED NOT NULL,
  `id_evento` int UNSIGNED NOT NULL,
  `id_campo` int UNSIGNED NOT NULL,
  `tipo` char(1) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `valore_numerico` int DEFAULT NULL,
  `id_opzione` int UNSIGNED DEFAULT NULL
) ;

--
-- Indici per le tabelle scaricate
--

--
-- Indici per le tabelle `campo_evento`
--
ALTER TABLE `campo_evento`
  ADD PRIMARY KEY (`id_campo`),
  ADD UNIQUE KEY `uq_campo_nome` (`id_evento`,`nome`),
  ADD UNIQUE KEY `uq_campo_tipo` (`id_campo`,`tipo`),
  ADD UNIQUE KEY `uq_campo_evento_tipo` (`id_campo`,`id_evento`,`tipo`);

--
-- Indici per le tabelle `completamento_gruppo`
--
ALTER TABLE `completamento_gruppo`
  ADD PRIMARY KEY (`id_completamento`),
  ADD UNIQUE KEY `uq_completamento_scheda_gruppo` (`id_scheda`,`id_gruppo`),
  ADD KEY `idx_completamento_scansione` (`id_scheda`,`id_oggetto`),
  ADD KEY `idx_completamento_gruppo` (`id_gruppo`);

--
-- Indici per le tabelle `evento`
--
ALTER TABLE `evento`
  ADD PRIMARY KEY (`id_evento`),
  ADD UNIQUE KEY `uq_evento_nome` (`nome`),
  ADD UNIQUE KEY `uq_evento_gestore` (`id_gestore`);

--
-- Indici per le tabelle `gruppi_oggetti`
--
ALTER TABLE `gruppi_oggetti`
  ADD PRIMARY KEY (`id_gruppo`),
  ADD KEY `fk_evento` (`id_evento`);

--
-- Indici per le tabelle `gruppi_oggetti_membri`
--
ALTER TABLE `gruppi_oggetti_membri`
  ADD UNIQUE KEY `id_gruppo` (`id_gruppo`,`id_oggetto`),
  ADD KEY `fk_oggotto` (`id_oggetto`);

--
-- Indici per le tabelle `messaggi`
--
ALTER TABLE `messaggi`
  ADD PRIMARY KEY (`id_messaggio`),
  ADD KEY `fk_scheda` (`id_scheda`),
  ADD KEY `fk_messaggi_mittente` (`id_scheda_mittente`);

--
-- Indici per le tabelle `oggetto`
--
ALTER TABLE `oggetto`
  ADD PRIMARY KEY (`id_oggetto`),
  ADD UNIQUE KEY `barcode` (`barcode`),
  ADD KEY `fk_oggetti` (`id_evento`);

--
-- Indici per le tabelle `opzione_campo`
--
ALTER TABLE `opzione_campo`
  ADD PRIMARY KEY (`id_campo`,`id_opzione`),
  ADD UNIQUE KEY `uq_opzione_etichetta` (`id_campo`,`etichetta`),
  ADD KEY `fk_opzione_campo` (`id_campo`,`tipo`);

--
-- Indici per le tabelle `opzione_oggetto`
--
ALTER TABLE `opzione_oggetto`
  ADD PRIMARY KEY (`id_opzione`),
  ADD KEY `fk_opzione_oggetto` (`id_oggetto`),
  ADD KEY `fk_opzione_oggetto_campo` (`id_campo`);

--
-- Indici per le tabelle `scansione`
--
ALTER TABLE `scansione`
  ADD PRIMARY KEY (`id_scheda`,`id_oggetto`),
  ADD KEY `fk_scansione_oggetto` (`id_oggetto`);

--
-- Indici per le tabelle `scheda`
--
ALTER TABLE `scheda`
  ADD PRIMARY KEY (`id_scheda`),
  ADD UNIQUE KEY `uq_scheda_accesso` (`id_evento`,`userid`),
  ADD UNIQUE KEY `uq_scheda_evento` (`id_scheda`,`id_evento`),
  ADD UNIQUE KEY `uq_scheda_userid` (`userid`),
  ADD UNIQUE KEY `uq_scheda_push_token` (`push_token`);

--
-- Indici per le tabelle `utente`
--
ALTER TABLE `utente`
  ADD PRIMARY KEY (`id_utente`),
  ADD UNIQUE KEY `uq_utente_userid` (`userid`);

--
-- Indici per le tabelle `valore_scheda`
--
ALTER TABLE `valore_scheda`
  ADD PRIMARY KEY (`id_scheda`,`id_campo`),
  ADD KEY `fk_valore_scheda` (`id_scheda`,`id_evento`),
  ADD KEY `fk_valore_campo` (`id_campo`,`id_evento`,`tipo`),
  ADD KEY `fk_valore_opzione` (`id_campo`,`id_opzione`);

--
-- AUTO_INCREMENT per le tabelle scaricate
--

--
-- AUTO_INCREMENT per la tabella `campo_evento`
--
ALTER TABLE `campo_evento`
  MODIFY `id_campo` int UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `completamento_gruppo`
--
ALTER TABLE `completamento_gruppo`
  MODIFY `id_completamento` bigint UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `evento`
--
ALTER TABLE `evento`
  MODIFY `id_evento` int UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `gruppi_oggetti`
--
ALTER TABLE `gruppi_oggetti`
  MODIFY `id_gruppo` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `messaggi`
--
ALTER TABLE `messaggi`
  MODIFY `id_messaggio` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `oggetto`
--
ALTER TABLE `oggetto`
  MODIFY `id_oggetto` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `opzione_oggetto`
--
ALTER TABLE `opzione_oggetto`
  MODIFY `id_opzione` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `scheda`
--
ALTER TABLE `scheda`
  MODIFY `id_scheda` bigint UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT per la tabella `utente`
--
ALTER TABLE `utente`
  MODIFY `id_utente` int UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- Limiti per le tabelle scaricate
--

--
-- Limiti per la tabella `campo_evento`
--
ALTER TABLE `campo_evento`
  ADD CONSTRAINT `fk_campo_evento` FOREIGN KEY (`id_evento`) REFERENCES `evento` (`id_evento`);

--
-- Limiti per la tabella `completamento_gruppo`
--
ALTER TABLE `completamento_gruppo`
  ADD CONSTRAINT `fk_completamento_gruppo` FOREIGN KEY (`id_gruppo`) REFERENCES `gruppi_oggetti` (`id_gruppo`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_completamento_scansione` FOREIGN KEY (`id_scheda`,`id_oggetto`) REFERENCES `scansione` (`id_scheda`, `id_oggetto`) ON DELETE CASCADE;

--
-- Limiti per la tabella `evento`
--
ALTER TABLE `evento`
  ADD CONSTRAINT `fk_evento_gestore` FOREIGN KEY (`id_gestore`) REFERENCES `utente` (`id_utente`);

--
-- Limiti per la tabella `gruppi_oggetti`
--
ALTER TABLE `gruppi_oggetti`
  ADD CONSTRAINT `fk_evento` FOREIGN KEY (`id_evento`) REFERENCES `evento` (`id_evento`) ON DELETE RESTRICT ON UPDATE RESTRICT;

--
-- Limiti per la tabella `gruppi_oggetti_membri`
--
ALTER TABLE `gruppi_oggetti_membri`
  ADD CONSTRAINT `fk_gruppo` FOREIGN KEY (`id_gruppo`) REFERENCES `gruppi_oggetti` (`id_gruppo`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT `fk_oggotto` FOREIGN KEY (`id_oggetto`) REFERENCES `oggetto` (`id_oggetto`) ON DELETE RESTRICT ON UPDATE RESTRICT;

--
-- Limiti per la tabella `messaggi`
--
ALTER TABLE `messaggi`
  ADD CONSTRAINT `fk_messaggi_mittente` FOREIGN KEY (`id_scheda_mittente`) REFERENCES `scheda` (`id_scheda`) ON DELETE RESTRICT ON UPDATE RESTRICT;

--
-- Limiti per la tabella `oggetto`
--
ALTER TABLE `oggetto`
  ADD CONSTRAINT `fk_oggetti` FOREIGN KEY (`id_evento`) REFERENCES `evento` (`id_evento`) ON DELETE RESTRICT ON UPDATE RESTRICT;

--
-- Limiti per la tabella `opzione_campo`
--
ALTER TABLE `opzione_campo`
  ADD CONSTRAINT `fk_opzione_campo` FOREIGN KEY (`id_campo`,`tipo`) REFERENCES `campo_evento` (`id_campo`, `tipo`);

--
-- Limiti per la tabella `opzione_oggetto`
--
ALTER TABLE `opzione_oggetto`
  ADD CONSTRAINT `fk_opzione_oggetto` FOREIGN KEY (`id_oggetto`) REFERENCES `oggetto` (`id_oggetto`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT `fk_opzione_oggetto_campo` FOREIGN KEY (`id_campo`) REFERENCES `campo_evento` (`id_campo`) ON DELETE RESTRICT ON UPDATE RESTRICT;

--
-- Limiti per la tabella `scansione`
--
ALTER TABLE `scansione`
  ADD CONSTRAINT `fk_scansione_oggetto` FOREIGN KEY (`id_oggetto`) REFERENCES `oggetto` (`id_oggetto`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_scansione_scheda` FOREIGN KEY (`id_scheda`) REFERENCES `scheda` (`id_scheda`) ON DELETE CASCADE;

--
-- Limiti per la tabella `scheda`
--
ALTER TABLE `scheda`
  ADD CONSTRAINT `fk_scheda_evento` FOREIGN KEY (`id_evento`) REFERENCES `evento` (`id_evento`);

--
-- Limiti per la tabella `valore_scheda`
--
ALTER TABLE `valore_scheda`
  ADD CONSTRAINT `fk_valore_campo` FOREIGN KEY (`id_campo`,`id_evento`,`tipo`) REFERENCES `campo_evento` (`id_campo`, `id_evento`, `tipo`),
  ADD CONSTRAINT `fk_valore_opzione` FOREIGN KEY (`id_campo`,`id_opzione`) REFERENCES `opzione_campo` (`id_campo`, `id_opzione`),
  ADD CONSTRAINT `fk_valore_scheda` FOREIGN KEY (`id_scheda`,`id_evento`) REFERENCES `scheda` (`id_scheda`, `id_evento`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
