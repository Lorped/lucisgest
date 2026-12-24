# Lucisgest

## Avvio locale

L'API PHP si trova in `../www/api` e usa la connessione MySQL configurata in
`../www/api/db2.inc.php`. Il server web la espone all'indirizzo
`http://127.0.0.1/lucisgest-api/` sulla porta 80.
Per avviare Angular, dalla directory `lucisgest` eseguire `npm start`.
Il server Angular inoltra `/lucisgest-api` al server web attraverso `proxy.conf.json`.
In produzione pubblicare Angular e l'API sulla stessa origine HTTPS, mantenendo
`/lucisgest-api/auth.php`, `/lucisgest-api/eventi.php`, `/lucisgest-api/campi.php`
e `/lucisgest-api/oggetti.php` disponibili e proteggendo le API gestionali con controlli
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
il suo evento è `onhold`; le sessioni già attive non vengono interrotte. I
gestori possono creare i campi del proprio evento: numerici con limiti interi
tra 0 e 2147483647, con minimo inferiore al massimo, liste
con almeno un'opzione e attributi sì/no. Il gestore può modificarne il nome,
i limiti numerici e le opzioni delle liste, o eliminarli insieme ai relativi
valori nelle schede, anche con la configurazione bloccata; il blocco impedisce
l'aggiunta di nuovi campi.
Se esistono schede, la modifica dei limiti richiede conferma e adegua ai nuovi
limiti gli eventuali valori fuori intervallo. Le altre voci del menu sono
segnaposto. Un'opzione già utilizzata non può essere eliminata; rinominarla
richiede conferma e aggiorna il testo visualizzato nelle schede collegate.
Gli amministratori accedono alla stessa gestione scegliendo esplicitamente
un evento; possono cambiarlo solo dopo aver salvato o annullato le modifiche
ai campi in corso.

La gestione oggetti permette ai gestori di vedere, creare ed eliminare gli
oggetti del proprio evento; gli amministratori devono prima selezionare un
evento. Nome e descrizione sono obbligatori. Il server genera un barcode
numerico univoco di 12 cifre; l'eliminazione, previa conferma, rimuove anche
le eventuali opzioni associate all'oggetto.

L'API richiede che `evento` contenga `id_gestore` (chiave esterna verso
`utente.id_utente`, univoca) e `status` (`attivo` o `onhold`), come nello schema
del database in uso. Il vecchio dump `../lucisdb.sql` non include questi campi.

### Migrazione dei tipi di campo

Prima di usare la gestione campi, eseguire una sola volta
`php/migrazione-campi-nla.sql` sul database `lucisdb`, dopo un backup verificato
e fermando tutte le scritture. Lo script presuppone i vincoli
`ck_campo_tipo_limiti` e `ck_valore_tipo` dello schema precedente, e l'assenza
di trigger e procedure che gestiscano queste tabelle. In presenza di trigger o
procedure (ad esempio `salva_scheda` nel vecchio script completo), occorre
adattarli separatamente prima di riattivare l'applicazione. Gli `ALTER TABLE`
non sono atomici: in caso di errore ripristinare il backup.

La migrazione converte in `N` i vecchi campi numerici `A` e i relativi valori;
il nuovo `A` indica un attributo sì/no, presente in `valore_scheda` solo per
il sì, con `valore_numerico` e `id_opzione` nulli. La compilazione e il
salvataggio delle schede non sono ancora implementati in Lucisgest.

Per verificare il progetto eseguire `npm run build` e `npm test -- --watch=false`.
