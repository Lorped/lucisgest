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

## Funzionalità implementate

### Accesso e gestione eventi

Il login legge `lucisdb.utente` (`userid`, `password_hash`, `ruolo`). Le
password devono essere salvate con `password_hash()` di PHP e sono verificate
con `password_verify()`. Non viene creato automaticamente alcun account.
La sessione usa un cookie HttpOnly, SameSite Strict e Secure su HTTPS; la
password non viene memorizzata nel browser. Gli amministratori possono creare
eventi e relativi gestori, reimpostare le password e cambiare lo stato tra
`attivo` e `onhold`. Il nome suggerito per il gestore usa il numero effettivo
dell'evento se non viene modificato; la creazione è atomica. Le password dei
gestori accettano fino a 72 byte. Un gestore non può effettuare il login quando
il suo evento è `onhold`; le sessioni già attive non vengono interrotte.

### Gestione campi

I gestori possono creare i campi del proprio evento: numerici con limiti interi
tra 0 e 2147483647, con minimo inferiore al massimo, liste
con almeno un'opzione e attributi sì/no. Il gestore può modificarne il nome,
i limiti numerici e le opzioni delle liste, o eliminarli insieme ai relativi
valori nelle schede, anche con la configurazione bloccata; il blocco impedisce
l'aggiunta di nuovi campi.
Se esistono schede, la modifica dei limiti richiede conferma e adegua ai nuovi
limiti gli eventuali valori fuori intervallo. Un valore di lista usato nelle
schede o nelle opzioni degli oggetti non può essere eliminato; rinominarlo
richiede conferma se usato nelle schede e aggiorna il testo visualizzato.
Gli amministratori accedono alla stessa gestione scegliendo esplicitamente
un evento; possono cambiarlo solo dopo aver salvato o annullato le modifiche
ai campi in corso.

### Gestione oggetti

La gestione oggetti permette ai gestori di vedere, creare, modificare ed eliminare gli
oggetti del proprio evento; gli amministratori devono prima selezionare un
evento. Nome e descrizione sono obbligatori. Il server genera un barcode
numerico univoco di 12 cifre; l'eliminazione, previa conferma, rimuove anche
le eventuali opzioni associate all'oggetto. La modifica consente di aggiornare
nome e descrizione senza cambiare il barcode; il salvataggio è disponibile solo
se almeno uno dei due campi è cambiato. Dalla pagina di modifica si torna
all'elenco mantenendo l'evento selezionato.
Per ogni oggetto si possono aggiungere ed eliminare opzioni con un campo
numerico dell'evento, un valore intero compreso nei suoi limiti e un testo.
Sono disponibili anche opzioni legate agli attributi sì/no: l'opzione
corrisponde all'attributo impostato su sì.
Le opzioni possono riferirsi anche a un valore di un campo lista; ne mostrano
l'etichetta aggiornata. Ogni opzione è visibile nella pagina di modifica e in
una riga sotto l'oggetto nell'elenco, con campo, valore e testo associato.
Un campo usato da opzioni non può essere eliminato; i suoi limiti non possono
escludere i valori delle opzioni esistenti.

## Funzionalità non ancora disponibili

Le voci di gestione eventi e gestione utenti sono segnaposto. La compilazione
e il salvataggio delle schede non sono ancora implementati in Lucisgest.

## Verifica
Per verificare il progetto eseguire `npm run build` e `npm test -- --watch=false`.
