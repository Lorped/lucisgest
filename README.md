# Lucisgest

## Avvio locale

L'API PHP si trova in `../www/api` e usa la connessione MySQL configurata in
`../www/api/db2.inc.php`. Il server web la espone all'indirizzo
`http://127.0.0.1/lucisgest-api/` sulla porta 80.
Per avviare Angular, dalla directory `lucisgest` eseguire `npm start`.
Il server Angular inoltra `/lucisgest-api` al server web attraverso `proxy.conf.json`.
In produzione pubblicare Angular e l'API sulla stessa origine HTTPS, mantenendo
`/lucisgest-api/auth.php`, `/lucisgest-api/eventi.php`, `/lucisgest-api/campi.php`,
`/lucisgest-api/oggetti.php`, `/lucisgest-api/utenti.php` e
`/lucisgest-api/password.php`, `/lucisgest-api/messaggi.php` disponibili e
proteggendo le API gestionali con controlli di sessione e autorizzazione lato
server. Configurare anche limiti ai tentativi
di accesso sul server.

Le dipendenze PHP per i QR e Google API usano lo stesso `php/vendor/autoload.php`.
Per ricreare la directory da distribuire, eseguire `composer install --no-dev
--optimize-autoloader` nella directory `php`, usando il `composer.lock` del
progetto. Il server di produzione deve soddisfare i requisiti PHP e delle
estensioni delle dipendenze installate.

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
Un evento può essere cancellato solo quando è `onhold`; la conferma esplicita
avvia una transazione che rimuove i dati collegati (messaggi compresi) e
l'account del gestore rispettando i vincoli referenziali.

### Gestione campi

I gestori possono creare i campi del proprio evento: numerici con limiti interi
tra 0 e 2147483647, con minimo inferiore al massimo; numerici opzionali con
minimo fisso a 0 e massimo indicato; liste con almeno un'opzione e attributi sì/no.
Il gestore può modificarne il nome,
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

Per abilitare i campi numerici opzionali su un database esistente, applicare
una sola volta `../migrazione-campi-opzionali.sql` dopo un backup e dopo aver
fermato le scritture.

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

### Selezione oggetti per la stampa

La pagina Stampa oggetti mostra gli oggetti dell'evento associato al gestore;
gli amministratori scelgono l'evento. Si possono selezionare singoli oggetti o
tutti e indicare una quantità intera da 1 a 10. Il pulsante invia in una nuova
scheda una richiesta POST a `/lucisgest-api/stampaoggetti.php`: `righe`
contiene un array JSON di oggetti con `id_oggetto`
e `quantita`; per gli amministratori viene inviato anche `id_evento`.
Lo script verifica la sessione, la selezione, le quantità e l'appartenenza
degli oggetti all'evento; usa BaconQrCode per incorporare i QR SVG nei
cartellini, senza file temporanei. I dati della selezione sono usati direttamente
e la tabella `prestampa` non viene letta o modificata.

### Gestione utenti

La gestione utenti elenca i nomi dei personaggi e gli userid delle schede
dell'evento associato al gestore; gli amministratori selezionano un evento.
Le schede con userid nel formato `evX-idY` sono ordinate per progressivo
numerico crescente, seguite dagli eventuali altri userid in ordine testuale.
Il nome giocatore è inizialmente visibile e può essere nascosto. È possibile
scegliere anche i campi dell'evento da aggiungere come colonne. Per le
liste si mostra l'etichetta, per gli attributi la presenza indica sì e
l'assenza indica no; gli altri valori mancanti sono indicati con un trattino.
La scelta delle colonne viene ripristinata ai valori iniziali cambiando evento.
Le colonne visibili possono essere riordinate trascinandone il titolo. Il
titolo consente anche il riordino da tastiera; l'ordine vale per la
visualizzazione corrente.
La colonna di selezione rimane sempre a sinistra; permette di selezionare
singole schede o tutte. La rimozione richiede conferma ed è atomica: elimina
anche i valori, i messaggi inviati o indirizzati alle schede, le scansioni e
i relativi completamenti. I messaggi generali dell'evento restano disponibili.
È possibile creare una scheda compilando il nome del personaggio e tutti i
campi dell'evento: per gli attributi sì/no si usa una casella di spunta. Il
server assegna `evX-idY`, dove X è l'evento e Y è il massimo progressivo
presente per quell'evento più uno; l'ultimo numero eliminato può essere
riutilizzato. Il nome giocatore proposto è `PlayerY` e può essere modificato;
se non viene modificato, usa il progressivo effettivo al salvataggio. La
password numerica è generata casualmente dal server e ne viene conservato
soltanto l'hash. La creazione della prima scheda blocca l'aggiunta di campi.

### Gestione messaggi

La pagina mostra i messaggi dell'evento dal più recente, con mittente e
destinatario. I gestori accedono al proprio evento, gli amministratori ne
selezionano uno. Nel pannello di invio si utilizza la stessa tabella di
selezione utenti, comprese le colonne aggiuntive e il loro riordino.
L'invio è atomico: il mittente è Narrazione (0) e, se sono selezionate tutte
le schede presenti al momento dell'invio, viene creato un solo messaggio per
tutti (destinatario -1); altrimenti viene creato un messaggio per destinatario.
I messaggi per tutti sono visibili anche alle schede create successivamente.

Su un database esistente, prima di usare le applicazioni aggiornate applicare
`php/migrazione-messaggi.sql` dopo un backup e con le scritture sospese: la
migrazione converte gli identificativi di evento e scheda e i relativi
riferimenti in `INT` con segno, compreso il destinatario dei messaggi.
I valori esistenti e i prossimi auto-incrementi devono rientrare nel limite
2147483647; altrimenti il controllo interrompe la migrazione prima delle
modifiche. La procedura richiede il privilegio `CREATE ROUTINE`. Se il controllo
si interrompe, rimuovere la procedura
`lucis_verifica_identificativi_int_20261230` prima di riprovare. Le modifiche
allo schema non sono transazionali: per un errore successivo ripristinare il
backup. Pubblicare anche gli script aggiornati di `lucisapp/php`.

### Gestione password

Il gestore può reimpostare le password delle schede del proprio evento;
l'amministratore sceglie l'evento. Il reset collettivo richiede conferma ed è
atomico: per ogni userid genera una password composta dall'userid e quattro
cifre casuali, separate da un trattino. Per esempio, `ev1-id2-0042`. La
tabella delle password generate è visibile soltanto nella pagina corrente.
Nel database viene salvato esclusivamente l'hash. Le password inserite e quelle
generate devono rispettare il limite di 72 byte; un userid troppo lungo
impedisce il reset collettivo senza modificare alcuna scheda.
Questo formato ha solo 10.000 combinazioni per userid ed è debole: è essenziale
proteggere l'accesso e applicare limiti ai tentativi di autenticazione.

## Verifica
Per verificare il progetto eseguire `npm run build` e `npm test -- --watch=false`.
Per verificare la migrazione usare esclusivamente un server MySQL di test
isolato, con un utente autorizzato a creare ed eliminare database temporanei:

```bash
LUCIS_TEST_MYSQL_SOCKET=/percorso/socket LUCIS_TEST_MYSQL_USER=root \
  node --test php/tests/migrazione-int.test.mjs
```
