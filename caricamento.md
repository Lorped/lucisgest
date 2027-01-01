# Caricamento massivo di campi e schede personaggio

Specifiche del file di input per caricare in un solo passaggio i campi di un
evento e le schede personaggio.

> La funzione di importazione non è ancora implementata: questo documento
> definisce il formato e le regole che dovrà rispettare.

## 1. Formato del file

| Proprietà | Valore |
| --- | --- |
| Formato | JSON (un solo oggetto) |
| Codifica | UTF-8 |
| Estensione | `.json` |
| Dimensione massima | 2 MB |
| Numero massimo di schede | 1000 |

Il file non contiene l'evento di destinazione. Il gestore carica sempre nel
proprio evento; l'amministratore sceglie l'evento prima del caricamento.

## 2. Struttura generale

```json
{
  "versione": 1,
  "campi": [],
  "schede": []
}
```

| Proprietà | Tipo | Obbligatoria | Descrizione |
| --- | --- | --- | --- |
| `versione` | intero | sì | Versione del formato. Deve valere `1`. |
| `campi` | array | no | Campi da creare nell'evento. |
| `schede` | array | no | Schede personaggio da creare. |

Almeno uno tra `campi` e `schede` deve contenere un elemento. Le proprietà non
previste da queste specifiche sono un errore.

## 3. Campi dell'evento (`campi`)

L'ordine degli elementi è l'ordine dei campi nella scheda. I nuovi campi sono
aggiunti dopo quelli già presenti.

| Proprietà | Tipo | Obbligatoria | Descrizione |
| --- | --- | --- | --- |
| `nome` | stringa | sì | Da 1 a 100 caratteri. Unico nell'evento. |
| `tipo` | stringa | sì | `N`, `O`, `L` oppure `A`. |
| `minimo` | intero | solo per `N` | Valore minimo. |
| `massimo` | intero | solo per `N` e `O` | Valore massimo. |
| `opzioni` | array di stringhe | solo per `L` | Valori della lista. |

Una proprietà non prevista per il tipo del campo è un errore.

| Tipo | Significato | Regole di definizione |
| --- | --- | --- |
| `N` | Numerico | `0 ≤ minimo < massimo ≤ 2147483647` |
| `O` | Numerico opzionale | `1 ≤ massimo ≤ 2147483647`; il minimo è sempre 0 e non va indicato |
| `L` | Lista | Almeno un'opzione, ciascuna da 1 a 150 caratteri, senza duplicati |
| `A` | Attributo sì/no | Nessuna proprietà aggiuntiva |

## 4. Schede personaggio (`schede`)

| Proprietà | Tipo | Obbligatoria | Descrizione |
| --- | --- | --- | --- |
| `nome_personaggio` | stringa | sì | Da 1 a 150 caratteri. |
| `nome_giocatore` | stringa | no | Da 1 a 150 caratteri. Se assente vale `PlayerY`. |
| `valori` | oggetto | sì, anche vuoto (`{}`) | Valori dei campi, indicizzati per nome del campo. |

Le chiavi di `valori` possono riferirsi ai campi definiti nel file o a quelli
già presenti nell'evento. Una chiave che non corrisponde a nessun campo è un
errore.

| Tipo del campo | Valore ammesso | Se la chiave è assente |
| --- | --- | --- |
| `N` | Intero tra `minimo` e `massimo` | Errore |
| `O` | Intero tra 0 e `massimo`, oppure `null` | Campo vuoto |
| `L` | Stringa uguale a una delle opzioni | Errore |
| `A` | `true` oppure `false` | `false` |

I numeri sono interi JSON: `"3"` e `2.5` non sono ammessi. Lo stesso vale per
`true` e `false`, che non possono essere scritti come stringhe o come `0` e `1`.

### Userid e password

Non vanno indicati nel file.

- Lo userid è assegnato dal server nel formato `evX-idY`, nell'ordine delle
  schede nel file. `X` è l'evento e `Y` il progressivo.
- A ogni scheda viene assegnata una password casuale, di cui è salvato solo
  l'hash. Per ottenere password da consegnare si usa **Gestione password**.
  Il reset collettivo cambia le password di tutte le schede dell'evento,
  comprese quelle esistenti prima del caricamento.

## 5. Regole sui testi

- Gli spazi iniziali e finali di nomi e opzioni vengono rimossi prima dei
  controlli. I testi non possono andare a capo.
- Nel confronto di nomi dei campi e opzioni non contano maiuscole e accenti:
  `Forza` e `forza` sono duplicati.
- In `valori`, nomi dei campi e opzioni vanno scritti come nella definizione.
- Due schede possono avere lo stesso nome personaggio.

## 6. Regole di caricamento

1. Il file viene controllato per intero prima di scrivere i dati.
2. Il caricamento è atomico: con un solo errore non viene salvato nulla.
3. Prima vengono creati i campi, poi le schede.
4. Se `campi` non è vuoto, la configurazione dell'evento non deve essere
   bloccata. La configurazione si blocca con la creazione della prima scheda.
5. Un campo con lo stesso nome di uno esistente è un errore: l'importazione non
   modifica né sostituisce i dati.
6. Ogni caricamento crea nuove schede. Ripetere lo stesso file con sole schede
   le duplica.

## 7. Segnalazione degli errori

Il controllo riporta tutti gli errori trovati, ognuno con la posizione nel file
(indici a partire da 0) e un messaggio. Per esempio:

```text
campi[1].massimo: deve essere maggiore di minimo
schede[4].valori["Clan"]: "Ventrew" non è un'opzione del campo
```

## 8. Esempio completo

```json
{
  "versione": 1,
  "campi": [
    { "nome": "Forza", "tipo": "N", "minimo": 1, "massimo": 5 },
    { "nome": "Punti bonus", "tipo": "O", "massimo": 10 },
    { "nome": "Clan", "tipo": "L", "opzioni": ["Brujah", "Toreador", "Ventrue"] },
    { "nome": "Volo", "tipo": "A" }
  ],
  "schede": [
    {
      "nome_personaggio": "Elena Valeri",
      "nome_giocatore": "Mario Rossi",
      "valori": {
        "Forza": 3,
        "Punti bonus": 2,
        "Clan": "Toreador",
        "Volo": true
      }
    },
    {
      "nome_personaggio": "Brann",
      "valori": {
        "Forza": 5,
        "Clan": "Brujah"
      }
    }
  ]
}
```

Nella seconda scheda il nome giocatore viene generato, `Punti bonus` resta
vuoto e `Volo` vale no.
