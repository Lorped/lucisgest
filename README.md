# Lucisgest

## Avvio locale

L'API PHP si trova in `../www/api` e usa la connessione MySQL configurata in
`../www/api/db2.inc.php`. Il server web la espone all'indirizzo
`http://127.0.0.1/lucisgest-api/` sulla porta 80.
Per avviare Angular, dalla directory `lucisgest` eseguire `npm start`.
Il server Angular inoltra `/lucisgest-api` al server web attraverso `proxy.conf.json`.
In produzione pubblicare Angular e l'API sulla stessa origine HTTPS, mantenendo
`/lucisgest-api/auth.php` e `/lucisgest-api/eventi.php` disponibili e proteggendo le API gestionali con controlli
di sessione e autorizzazione lato server. Configurare anche limiti ai tentativi
di accesso sul server.

Il login legge `lucisdb.utente` (`userid`, `password_hash`, `ruolo`). Le
password devono essere salvate con `password_hash()` di PHP e sono verificate
con `password_verify()`. Non viene creato automaticamente alcun account.
La sessione usa un cookie HttpOnly, SameSite Strict e Secure su HTTPS; la
password non viene memorizzata nel browser. Gli amministratori possono creare
eventi e relativi gestori, reimpostare le password e cambiare lo stato tra
`attivo` e `onhold`. Il nome suggerito per il gestore usa il numero effettivo
dell'evento se non viene modificato; la creazione è atomica. Le password dei
gestori accettano fino a 72 byte. Un gestore non può effettuare il login quando
il suo evento è `onhold`; le sessioni già attive non vengono interrotte. Le
altre voci del menu sono segnaposto.

L'API richiede che `evento` contenga `id_gestore` (chiave esterna verso
`utente.id_utente`, univoca) e `status` (`attivo` o `onhold`), come nello schema
del database in uso. Il vecchio dump `../lucisdb.sql` non include questi campi.

Per verificare il progetto eseguire `npm run build` e `npm test -- --watch=false`.
