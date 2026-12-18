# Servizio cs-guida (mini guida Cocktail System)

Cosa succede quando qualcuno lascia l'email nel modulo della landing `danielsportelli.it/CS/`.

## Il percorso
1. La persona mette i numeri nello scontrino, scrive l'email, spunta il consenso obbligatorio (ricevere la guida) e, se vuole, quello facoltativo (altre email).
2. La pagina chiama questo servizio (`POST /richiesta`, Worker Cloudflare `cs-guida`).
3. Il servizio fa quattro cose:
   - **manda la mail alla persona** (via Brevo, da `info@danielsportelli.it`) con lo scontrino, il pulsante "Leggete la guida" (versione web, si legge bene da telefono) e il PDF in allegato;
   - **avvisa Daniel** con una mail a `info@danielsportelli.it` ("Nuovo contatto dalla guida Cocktail System");
   - **scrive una riga nel foglio Google "CRM Cocktail System"** (una per ogni richiesta, anche senza consenso alle altre email);
   - **aggiunge il contatto alla lista Brevo n. 3 solo se ha spuntato il consenso facoltativo.**
4. Se la mail alla persona non parte, la pagina mostra l'errore e il contatto non viene registrato.

## Dove stanno i contatti (non nel repo)
Questo repo è **pubblico**: gli indirizzi email non vanno mai scritti qui.

| Dove | Chi contiene | Per cosa si può usare |
|---|---|---|
| Foglio Google "CRM Cocktail System" | tutti quelli che hanno chiesto la guida (data, email, numeri dello scenario, consenso, stato) | seguire i contatti uno a uno: richiamarli se hanno prenotato, rispondere a domande |
| Lista Brevo n. 3 | solo chi ha dato il consenso facoltativo | newsletter e altre email su Cocktail System |

Regola: chi non ha spuntato il consenso facoltativo ha chiesto **solo la guida**. Non va inserito in liste per mail promozionali (vale anche per le aziende).

## File
- `src/index.js`: il servizio. Costanti in cima: link della guida web (`GUIDA_WEB`), PDF (`PDF_URL`), link Calendly (`CALL_URL`).
- `wrangler.toml`: nome del servizio e numero della lista Brevo (`BREVO_LIST_ID`).
- `apps-script.gs`: script del foglio Google (riceve le righe).
- Pagina guida: `CS/guida-q7k3m9x2/index.html` (versione web, `noindex`) e `CS/guida-cocktail-system-q7k3m9x2.pdf` (da stampare). Il codice nel nome è l'indirizzo "non indovinabile": non va tolto.

## Pubblicare una modifica
```
cd CS/servizio-guida
npx wrangler deploy
```
I segreti (`BREVO_API_KEY`, `SHEET_URL`, `SHEET_TOKEN`) stanno su Cloudflare, non nel repo: `npx wrangler secret list` mostra i nomi.

## Limiti
Al massimo 3 richieste all'ora per indirizzo IP e 60 al giorno in totale. Il campo `sito` del modulo è una trappola per i bot e deve restare vuoto.

## Provare il percorso
1. Dalla landing aprire "Approfondisci", inserire un indirizzo proprio e spuntare il consenso obbligatorio.
2. Controllare: messaggio di conferma sulla pagina, mail ricevuta (link "Leggete la guida" e PDF), avviso su `info@danielsportelli.it`, nuova riga nel foglio (cancellarla dopo la prova).
3. Il link "Leggete la guida" deve aprire la versione web, il pulsante finale la prenotazione della call.
