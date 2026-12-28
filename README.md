# Dashboard Cliente MC Agency — pubblicazione gratuita su Netlify

Questa cartella contiene una web app pronta per Netlify:

- frontend statico in `public/`;
- backend in Netlify Functions (`netlify/functions/api.mjs`, già compilato);
- dati condivisi in Netlify Blobs;
- Area Agenzia protetta da password;
- Area Cliente separata, con codice personale per ogni azienda;
- sezioni Panoramica, Clienti, Lavori, Contenuti, Analytics Instagram/Facebook/Inserzioni/Sito, Calendario, Richieste e Pagamenti.

Il primo cliente già presente è **Di Gaspero**, canone **900 €/mese**, sito completato e social in corso. Non sono state inserite metriche inventate.

## 1. Variabili d’ambiente obbligatorie

Prima di usare la dashboard, in Netlify imposta queste due variabili:

| Nome | Valore da scegliere |
|---|---|
| `AGENCY_PASSWORD` | Password lunga e unica per entrare in Area Agenzia, minimo 10 caratteri. Non usare la password di Instagram, Gmail o Netlify. |
| `AUTH_SECRET` | Stringa casuale di almeno 32 caratteri usata per firmare le sessioni. Non condividerla e non cambiarla senza motivo: cambiando il segreto, le sessioni aperte scadono. |

Se una variabile manca o è troppo corta, la dashboard mostra un errore di configurazione e non consente l’accesso. È voluto: senza queste protezioni non deve partire.

Non scrivere mai i valori reali in file, chat o screenshot. Nel progetto c’è solo `.env.example` con valori finti.

## 2. Pubblicazione con Netlify Drop (metodo più semplice)

1. Crea o accedi al tuo account gratuito su Netlify.
2. Apri la pagina dei siti e cerca l’area **Netlify Drop** / “Drag and drop your site output folder here”.
3. Trascina il file `mc-agency-dashboard-netlify.zip` oppure la cartella `mc-agency-dashboard-netlify` decompressa.
   - Se trascini lo zip, deve contenere `netlify.toml`, `public/` e `netlify/functions/` nella radice, come quello preparato.
4. Attendi la fine del deploy. Netlify assegnerà un indirizzo gratuito tipo `nome-casuale.netlify.app`.
5. Vai in **Site configuration → Environment variables** e aggiungi `AGENCY_PASSWORD` e `AUTH_SECRET`.
6. Dopo aver salvato le variabili, fai un nuovo deploy: **Deploys → Trigger deploy → Deploy site**. Le variabili vengono lette dalle Functions del nuovo deploy.
7. Apri l’indirizzo `.netlify.app`, entra in **Area Agenzia** con la password scelta.
8. Vai in **Clienti**, premi **Genera codice** su Di Gaspero e copia il codice mostrato. Viene mostrato una sola volta; in database è salvato solo il suo hash.
9. Manda al cliente il link della dashboard e il suo codice personale, preferibilmente in due messaggi separati.

Se Netlify Drop non accetta lo zip o non riconosce le Functions, usa il metodo Git/CLI qui sotto: è il metodo più affidabile per progetti con backend.

## 3. Pubblicazione da Git o Netlify CLI

### Da Git

1. Carica questa cartella in un repository Git privato.
2. In Netlify scegli **Add new site → Import an existing project**.
3. Seleziona il repository.
4. Imposta:
   - **Build command:** `npm run build`
   - **Publish directory:** `public`
   - **Functions directory:** `netlify/functions`
5. Aggiungi le due variabili d’ambiente prima del deploy, oppure aggiungile dopo e rilancia il deploy.
6. Premi **Deploy site**.

### Da Netlify CLI

Con Node.js installato:

```bash
cd mc-agency-dashboard-netlify
npm install
npm run build
npx netlify login
npx netlify init
npx netlify env:set AGENCY_PASSWORD
npx netlify env:set AUTH_SECRET
npx netlify deploy --prod
```

La CLI chiederà i valori delle variabili senza doverli scrivere nel codice. Non incollare password o segreti in file del progetto.

## 4. Scegliere il nome gratuito `.netlify.app`

Dopo il primo deploy:

1. Apri il sito in Netlify.
2. Vai in **Site configuration → General → Site details** (in alcune interfacce: **Site settings → Change site name**).
3. Cambia il nome in qualcosa come `mc-agency-dashboard`, se disponibile.
4. L’indirizzo diventerà `https://mc-agency-dashboard.netlify.app`.

Il nome deve essere unico su Netlify. Se è occupato, prova `mcagency-udine-dashboard` o `dashboard-mc-agency-udine`. Non serve comprare un dominio.

## 5. Come si usa

### Area Agenzia

- Entra con `AGENCY_PASSWORD`.
- In **Clienti** crea le aziende, imposta canone e genera/rigenera il codice personale.
- Seleziona il cliente nel menu a sinistra.
- Inserisci lavori, contenuti da approvare, analytics mensili, appuntamenti, richieste e pagamenti.
- Per Instagram/Facebook/Inserzioni/Sito usa **Analytics → Inserisci mese**. Se inserisci di nuovo lo stesso cliente, mese e canale, il dato viene aggiornato invece di duplicarsi.
- Nelle Inserzioni, CTR, costo per clic e costo per risultato sono calcolati automaticamente.

### Area Cliente

- Il cliente sceglie **Area Cliente** e inserisce il codice personale.
- Vede solo lavori, contenuti, analytics, appuntamenti, richieste e pagamenti della propria azienda.
- Può approvare un contenuto, chiedere modifiche e inviare richieste.
- Non può vedere altri clienti, note interne agenzia o codici di accesso.

La separazione è applicata lato server: anche modificando la pagina nel browser, il cliente non riceve i dati degli altri.

## 6. Sicurezza e limiti

- La sessione dura 12 ore ed è firmata lato server con `AUTH_SECRET`.
- Il codice cliente è salvato come hash con salt; rigenerarlo invalida subito quello precedente.
- Non esiste recupero password automatico: se perdi `AGENCY_PASSWORD`, cambiala nelle variabili Netlify e fai un nuovo deploy.
- Le analytics sono manuali: non c’è ancora collegamento automatico a Instagram, Facebook, Meta Ads o Google Analytics.
- La dashboard non emette fatture e non sostituisce contabilità, contratto o home banking.
- Netlify Blobs va bene per iniziare con pochi clienti e aggiornamenti non simultanei. Se in futuro ci saranno molti utenti o automazioni frequenti, conviene passare a un database dedicato.
- Il piano gratuito Netlify ha limiti di utilizzo: controlla periodicamente la sezione Usage dell’account.

## 7. Backup

Il codice sorgente è nella cartella e nello zip: conservali come backup del programma.

I dati inseriti online stanno in Netlify Blobs e **non** sono contenuti nello zip. Al momento la dashboard non ha un pulsante di esportazione automatica. Per ridurre il rischio:

- conserva contratti, fatture e report originali anche fuori dalla dashboard;
- non eliminare il sito Netlify se vuoi mantenere i dati;
- prima di modifiche importanti, annota o esporta manualmente i dati essenziali;
- valuta in seguito una funzione di export/import JSON riservata all’agenzia.

## 8. Sviluppo e test locali

```bash
npm install
npm run check
npm test
npm run build
```

Per provare l’intera app in locale serve Netlify CLI (`npx netlify dev`) con le due variabili impostate nell’ambiente locale. Non committare file `.env` reali.

## Struttura

```text
mc-agency-dashboard-netlify/
├── netlify.toml
├── package.json
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── src/
│   └── api.mjs
├── netlify/functions/
│   └── api.mjs        # backend già compilato per il deploy manuale
├── scripts/
│   ├── build.mjs
│   └── test.mjs
└── README.md
```
