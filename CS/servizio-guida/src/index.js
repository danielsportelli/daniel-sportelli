// Servizio "cs-guida": a chi lascia l'email sulla landing Cocktail System manda via Brevo lo scontrino personalizzato e la mini guida (PDF).
// In più: avvisa Daniel, scrive una riga nel foglio Google (CRM) e, solo con il consenso facoltativo, aggiunge il contatto alla lista Brevo.
// Chiamato da CS/index.html: POST /richiesta  {email, cocktail, giorni, prezzo, marketing, sito}  ->  {ok:true}
// Il campo "sito" e una trappola per i bot (deve restare vuoto).
// Protezioni: solo dal sito danielsportelli.it, email valida, numeri limitati, max 3 invii all'ora per IP e max 60 al giorno in totale.
// Secret (wrangler secret put): BREVO_API_KEY, SHEET_URL (indirizzo /exec dello script Google), SHEET_TOKEN.
// Variabile (wrangler.toml): BREVO_LIST_ID (numero della lista Brevo per chi dà il consenso a ricevere altre email).
// Binding: LIMITI (KV, lo stesso di ocb-conferma: le chiavi qui hanno il prefisso "cs:").
const ORIGINI = ['https://danielsportelli.it', 'https://www.danielsportelli.it'];
const MAX_ORA_PER_IP = 3, MAX_GIORNO = 60;
// Mittente: Daniel Sportelli <info@danielsportelli.it> (dominio autenticato su Brevo). Non usare mai indirizzi di Cocktail Legend: sono progetti separati.
const MITTENTE = { name: 'Daniel Sportelli', email: 'info@danielsportelli.it' };
const NOTIFICA_A = 'info@danielsportelli.it';
// Guida: pagina web che si legge bene da telefono e da computer (nessun PDF).
const GUIDA_WEB = 'https://danielsportelli.it/CS/guida.html';
const CALL_URL = 'https://calendly.com/danielsportelli/pre-attivazione-cocktail-system?utm_source=email-guida';
const INVIO_ATTIVO = true;

function cors(origin) {
  return { 'Access-Control-Allow-Origin': ORIGINI.includes(origin) ? origin : ORIGINI[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
}
const risposta = (corpo, stato, origin) => new Response(JSON.stringify(corpo), { status: stato, headers: { 'Content-Type': 'application/json', ...cors(origin) } });
const num = (v, min, max, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const euro = (n) => new Intl.NumberFormat('it-IT', { useGrouping: 'always' }).format(n) + ' €';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- grafica dell'email (stessa del sito: petrolio, panna, arancio) ----------
// Solo tabelle e stili in linea: e cio che Gmail e Outlook leggono. Il carattere Shrikhand si vede dove la posta accetta i caratteri web (per esempio iPhone), altrove c'e Georgia.
const TITOLO = "font-family:Shrikhand,Georgia,'Times New Roman',serif;font-weight:700;font-style:italic;";
const TESTO = "font-family:'Albert Sans',Arial,Helvetica,sans-serif;";
function cornice(servizio, titolo, anteprima, corpo, piede) {
  return '<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + titolo + '</title>'
    + '<style>@font-face{font-family:Shrikhand;font-weight:700;font-style:italic;src:url(https://danielsportelli.it/font/shrikhand.woff2) format("woff2")}@font-face{font-family:"Albert Sans";font-weight:400 700;src:url(https://danielsportelli.it/font/albert-sans.woff2) format("woff2")}</style></head>'
    + '<body style="margin:0;padding:0;background:#FFF4DF;">'
    + '<div style="display:none;max-height:0;overflow:hidden;">' + anteprima + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF4DF;"><tr><td align="center" style="padding:0 0 28px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">'
    + '<tr><td bgcolor="#0A2428" style="background:#0A2428;padding:26px 24px 30px;border-bottom:8px solid #FF8A1E;"><div style="' + TESTO + 'font-size:14px;line-height:1.3;color:#C9D6D2;">Daniel Sportelli</div><div style="' + TITOLO + 'font-size:20px;line-height:1.3;color:#FFF4DF;">' + servizio + '</div><div style="' + TITOLO + 'font-size:36px;line-height:1.08;color:#FF8A1E;padding-top:20px;">' + titolo + '</div></td></tr>'
    + '<tr><td style="padding:26px 24px 0;' + TESTO + 'font-size:16px;line-height:1.6;color:#0A2428;">' + corpo + '</td></tr>'
    + '<tr><td style="padding:22px 24px 0;' + TESTO + 'font-size:13px;line-height:1.5;color:#46605F;">' + piede + '</td></tr>'
    + '</table></td></tr></table></body></html>';
}
const pulsante = (testo, url) => '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0;"><tr><td bgcolor="#FF8A1E" style="background:#FF8A1E;border-radius:999px;"><a href="' + url + '" style="display:inline-block;padding:15px 28px;' + TESTO + 'font-weight:700;font-size:17px;line-height:1.2;color:#0A2428;text-decoration:none;">' + testo + '</a></td></tr></table>';
const rigaDati = (a, b) => '<tr><td style="padding:10px 14px 10px 0;border-bottom:1px solid #D9D5C1;' + TESTO + 'font-size:15px;line-height:1.4;color:#46605F;vertical-align:top;">' + a + '</td><td align="right" style="padding:10px 0;border-bottom:1px solid #D9D5C1;' + TESTO + 'font-size:16px;line-height:1.4;font-weight:700;color:#0A2428;text-align:right;vertical-align:top;">' + b + '</td></tr>';
const totale = (etichetta, cifra) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 6px;"><tr><td style="' + TESTO + 'font-size:15px;font-weight:700;color:#0A2428;">' + etichetta + '</td><td align="right" style="' + TITOLO + 'font-size:34px;line-height:1.1;color:#0E444B;text-align:right;white-space:nowrap;">' + cifra + '</td></tr></table>';

function emailHtml(d) {
  return cornice('Cocktail System', 'Il fatturato che manca.', 'La mini guida e lo scontrino con i vostri numeri.',
    '<p style="margin:0 0 18px;">Grazie per l\'interesse. Ecco la mini guida e, qui sotto, lo scontrino con i numeri che avete inserito.</p>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-top:3px dashed #0E444B;border-bottom:3px dashed #0E444B;padding:18px 20px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + rigaDati('Cocktail al giorno', d.cocktail) + rigaDati('Giorni al mese', d.giorni) + rigaDati('Prezzo medio', euro(d.prezzo)) + rigaDati('Al mese', euro(d.mese)) + '</table>'
    + totale('Totale in<br>12 mesi', euro(d.anno))
    + '<div style="' + TESTO + 'font-size:13px;line-height:1.5;color:#46605F;padding-top:8px;">Stima sul fatturato, non sul margine.<br>È uno scenario, non una promessa di risultato.</div></td></tr></table>'
    + '<p style="margin:20px 0 0;">Nella guida spiego come calcolare il potenziale della vostra struttura, perché assumere un bartender non è la strada giusta con questi volumi e cosa serve per partire.</p>'
    + pulsante('Leggete la guida', GUIDA_WEB)
    + '<p style="margin:0 0 20px;">Se la vostra struttura è nel profilo giusto, il passo successivo è una call conoscitiva di 30 minuti, senza impegno: <a href="' + CALL_URL + '" style="color:#0E444B;font-weight:700;">prenotate qui</a>.</p>'
    + '<p style="margin:0;"><b>Daniel Sportelli</b><br><a href="mailto:info@danielsportelli.it" style="color:#0E444B;">info@danielsportelli.it</a></p>',
    'Avete ricevuto questa email perché avete chiesto la mini guida su <a href="https://danielsportelli.it/CS/" style="color:#46605F;">danielsportelli.it/CS</a>. Se non siete stati voi, potete ignorarla.');
}
function emailTesto(d) {
  return 'Grazie per l\'interesse. Ecco la mini guida e, qui sotto, lo scontrino con i numeri che avete inserito.\n\nCocktail al giorno: ' + d.cocktail + '\nGiorni al mese: ' + d.giorni + '\nPrezzo medio: ' + euro(d.prezzo) + '\nAl mese: ' + euro(d.mese) + '\nTotale in 12 mesi: ' + euro(d.anno)
    + '\n\nStima sul fatturato, non sul margine. È uno scenario, non una promessa di risultato.\n\nLeggete la guida (si legge bene dal telefono): ' + GUIDA_WEB
    + '\n\nPer prenotare la call conoscitiva di 30 minuti: ' + CALL_URL + '\n\nDaniel Sportelli\ninfo@danielsportelli.it';
}

async function brevoMail(env, corpo) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(corpo) });
  if (!r.ok) throw new Error('Brevo email: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const u = new URL(req.url);
    if (u.pathname === '/health') return new Response('ok');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (u.pathname !== '/richiesta' || req.method !== 'POST') return new Response('non trovato', { status: 404 });
    if (!ORIGINI.includes(origin)) return risposta({ ok: false }, 403, origin);

    let dati; try { dati = await req.json(); } catch (e) { return risposta({ ok: false }, 400, origin); }
    dati = dati || {};
    if (dati.sito) return risposta({ ok: true }, 200, origin);                                // trappola per bot: finge di aver inviato
    const email = String(dati.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return risposta({ ok: false, errore: 'email non valida' }, 400, origin);

    const d = { email, cocktail: num(dati.cocktail, 1, 200, 10), giorni: num(dati.giorni, 1, 31, 15), prezzo: num(dati.prezzo, 1, 100, 10), marketing: dati.marketing === true };
    d.mese = d.cocktail * d.giorni * d.prezzo; d.anno = d.mese * 12;

    // limiti
    const ip = req.headers.get('CF-Connecting-IP') || 'sconosciuto', ora = new Date().toISOString().slice(0, 13), giorno = ora.slice(0, 10);
    const kIp = 'cs:ip:' + ip + ':' + ora, kGiorno = 'cs:tot:' + giorno;
    const nIp = Number((await env.LIMITI.get(kIp)) || 0), nTot = Number((await env.LIMITI.get(kGiorno)) || 0);
    if (nIp >= MAX_ORA_PER_IP || nTot >= MAX_GIORNO) return risposta({ ok: false, errore: 'troppe richieste' }, 429, origin);
    await env.LIMITI.put(kIp, String(nIp + 1), { expirationTtl: 7200 });
    await env.LIMITI.put(kGiorno, String(nTot + 1), { expirationTtl: 172800 });

    if (!INVIO_ATTIVO) return risposta({ ok: true, inviata: false }, 200, origin);

    // 1) email al visitatore: se fallisce, la pagina lo deve sapere
    try {
      await brevoMail(env, { sender: MITTENTE, replyTo: MITTENTE, to: [{ email }], subject: 'La vostra mini guida: il fatturato che manca',
        htmlContent: emailHtml(d), textContent: emailTesto(d) });
    } catch (e) { console.error(String(e)); return risposta({ ok: false }, 502, origin); }

    // 2) il resto non blocca mai la risposta: avviso a Daniel, riga nel foglio, lista Brevo (solo con consenso)
    ctx.waitUntil((async () => {
      try {
        await brevoMail(env, { sender: MITTENTE, to: [{ email: NOTIFICA_A }], subject: 'Nuovo contatto dalla guida Cocktail System',
          htmlContent: '<p>' + esc(email) + '</p><p>Scenario: ' + d.cocktail + ' cocktail al giorno, ' + d.giorni + ' giorni al mese, ' + d.prezzo + ' € = ' + esc(euro(d.anno)) + ' l\'anno.</p><p>Consenso a ricevere altre email: ' + (d.marketing ? 'sì' : 'no') + '.</p>' });
      } catch (e) { console.error('notifica: ' + String(e)); }
      try {
        if (env.SHEET_URL) {
          const r = await fetch(env.SHEET_URL, { method: 'POST', body: new URLSearchParams({ token: env.SHEET_TOKEN || '', fonte: 'guida-cs', email, cocktail: d.cocktail, giorni: d.giorni, prezzo: d.prezzo, totale: d.anno, marketing: d.marketing ? 'Sì' : 'No' }) });
          if (!r.ok) console.error('foglio: HTTP ' + r.status);
        }
      } catch (e) { console.error('foglio: ' + String(e)); }
      try {
        const lista = Number(env.BREVO_LIST_ID);
        if (d.marketing && lista) {
          const r = await fetch('https://api.brevo.com/v3/contacts', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email, listIds: [lista], updateEnabled: true }) });
          if (!r.ok && r.status !== 204) console.error('lista Brevo: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
        }
      } catch (e) { console.error('lista Brevo: ' + String(e)); }
    })());

    return risposta({ ok: true }, 200, origin);
  }
};
