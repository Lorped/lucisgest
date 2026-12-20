# Lucisgest

## Avvio locale

L'API PHP si trova in `../www/api` e usa la connessione MySQL configurata in
`../www/api/db2.inc.php`. Il server web la espone all'indirizzo
`http://127.0.0.1/lucisgest-api/` sulla porta 80.
Per avviare Angular, dalla directory `lucisgest` eseguire `npm start`.
Il server Angular inoltra `/lucisgest-api` al server web attraverso `proxy.conf.json`.
In produzione pubblicare Angular e l'API sulla stessa origine HTTPS, mantenendo
`/lucisgest-api/auth.php` disponibile e proteggendo le API gestionali future con controlli
di sessione e autorizzazione lato server. Configurare anche limiti ai tentativi
di accesso sul server.

Il login legge `lucisdb.utente` (`userid`, `password_hash`, `ruolo`). Le
password devono essere salvate con `password_hash()` di PHP e sono verificate
con `password_verify()`. Non viene creato automaticamente alcun account.
La sessione usa un cookie HttpOnly, SameSite Strict e Secure su HTTPS; la
password non viene memorizzata nel browser. Le voci del menu sono segnaposto,
non ancora operazioni funzionanti.

Per verificare il progetto eseguire `npm run build` e `npm test -- --watch=false`.
