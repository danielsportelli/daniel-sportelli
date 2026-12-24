// Servizio "ocb-conferma" (nome interno, il servizio ora si chiama Cocktail Catering): manda a chi compila il modulo di Cocktail Catering un'email di conferma breve, via Brevo.
// La notifica a Daniel resta a Web3Forms (la pagina la invia come prima); qui parte SOLO la conferma al cliente.
// Chiamata dalla pagina CC/index.html: POST {email, sito, nome, data, ospiti, nazione, preventivo, extra, note} -> {ok:true}. Solo "email" e obbligatoria:
// gli altri campi servono al riepilogo nell'email e, se mancano, l'email resta valida. Il campo "sito" e una trappola per i bot (deve restare vuoto).
// Protezioni: solo dal sito danielsportelli.it, email valida, max 3 invii all'ora per IP e max 60 al giorno in totale.
// Secret: BREVO_API_KEY.  Binding: LIMITI (KV).
const ORIGINI = ['https://danielsportelli.it', 'https://www.danielsportelli.it'];
const MAX_ORA_PER_IP = 3, MAX_GIORNO = 60;
// Mittente: Daniel Sportelli <info@danielsportelli.it> (dominio autenticato su Brevo il 15/10/2026). Non usare mai indirizzi di Cocktail Legend: sono progetti separati.
const MITTENTE = { name: 'Daniel Sportelli', email: 'info@danielsportelli.it' };
const INVIO_ATTIVO = true;

function cors(origin) {
  return { 'Access-Control-Allow-Origin': ORIGINI.includes(origin) ? origin : ORIGINI[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
}
const risposta = (corpo, stato, origin) => new Response(JSON.stringify(corpo), { status: stato, headers: { 'Content-Type': 'application/json', ...cors(origin) } });

// Testo ricevuto dalla pagina: ripulito e accorciato; tutto cio che finisce nell'email viene "escapato".
const pulisci = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAGINA = 'https://danielsportelli.it/CC/';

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

// Email di conferma: dice chi scrive, di quale servizio si tratta e riepiloga la richiesta (le righe vuote non compaiono).
function emailConferma(d) {
  const righe = [['Data dell\'evento', d.data], ['Ospiti', d.ospiti], ['Luogo', d.nazione], ['Formula scelta', d.preventivo], ['Extra', d.extra], ['Note', d.note]].filter((r) => r[1]);
  const saluto = d.nome ? 'Ciao ' + esc(d.nome) + ',' : 'Ciao,';
  // La pagina manda "Open Bar Professionale · 80 ospiti — 3.300 €": la cifra va in grande, il resto e gia nelle altre righe.
  const taglio = d.preventivo.lastIndexOf(' — ');
  const formula = taglio > 0 ? d.preventivo.slice(0, taglio).split(' · ')[0] : d.preventivo, cifra = taglio > 0 ? d.preventivo.slice(taglio + 3) : '';
  const righeHtml = righe.map((r) => rigaDati(r[0], esc(r[0] === 'Formula scelta' ? formula : r[1]))).join('');
  const html = cornice('Cocktail Catering', 'Richiesta ricevuta.', 'Il riepilogo del tuo evento e del preventivo stimato.',
    '<p style="margin:0 0 14px;">' + saluto + '</p>'
    + '<p style="margin:0 0 14px;">grazie per la tua richiesta a <b>Cocktail Catering</b>, il servizio di open bar professionale per eventi aziendali.</p>'
    + (righe.length ? '<p style="margin:0 0 6px;">Ecco il riepilogo di quello che ci hai inviato:</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + righeHtml + '</table>' + (cifra ? totale('Preventivo stimato', esc(cifra)) : '') : '')
    + '<p style="margin:22px 0 14px;">Ti rispondiamo <b>il prima possibile</b> a questo indirizzo email, con il preventivo e i prossimi passi.</p>'
    + '<p style="margin:0;">A presto,<br><b>Daniel Sportelli</b><br><a href="mailto:info@danielsportelli.it" style="color:#0E444B;">info@danielsportelli.it</a></p>',
    'Hai ricevuto questa email perché hai compilato il modulo su <a href="' + PAGINA + '" style="color:#46605F;">danielsportelli.it/CC</a>. Se non sei stato tu, puoi ignorarla.');
  const testo = saluto + '\n\ngrazie per la tua richiesta a Cocktail Catering, il servizio di open bar professionale per eventi aziendali.\n\n'
    + (righe.length ? 'Ecco il riepilogo di quello che ci hai inviato:\n' + righe.map((r) => '- ' + r[0] + ': ' + r[1]).join('\n') + '\n\n' : '')
    + 'Ti rispondiamo il prima possibile a questo indirizzo email, con il preventivo e i prossimi passi.\n\nA presto,\nDaniel Sportelli\nCocktail Catering\ninfo@danielsportelli.it\n\n'
    + 'Hai ricevuto questa email perché hai compilato il modulo su ' + PAGINA + '. Se non sei stato tu, puoi ignorarla.';
  return { html, testo };
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const u = new URL(req.url);
    if (u.pathname === '/health') return new Response('ok');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (u.pathname !== '/conferma' || req.method !== 'POST') return new Response('non trovato', { status: 404 });
    if (!ORIGINI.includes(origin)) return risposta({ ok: false }, 403, origin);

    let dati; try { dati = await req.json(); } catch (e) { return risposta({ ok: false }, 400, origin); }
    const email = String((dati && dati.email) || '').trim();
    if (dati && dati.sito) return risposta({ ok: true }, 200, origin);                       // trappola per bot: finge di aver inviato
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return risposta({ ok: false, errore: 'email non valida' }, 400, origin);

    // limiti
    const ip = req.headers.get('CF-Connecting-IP') || 'sconosciuto', ora = new Date().toISOString().slice(0, 13), giorno = ora.slice(0, 10);
    const kIp = 'ip:' + ip + ':' + ora, kGiorno = 'tot:' + giorno;
    const nIp = Number((await env.LIMITI.get(kIp)) || 0), nTot = Number((await env.LIMITI.get(kGiorno)) || 0);
    if (nIp >= MAX_ORA_PER_IP || nTot >= MAX_GIORNO) return risposta({ ok: false, errore: 'troppe richieste' }, 429, origin);
    await env.LIMITI.put(kIp, String(nIp + 1), { expirationTtl: 7200 });
    await env.LIMITI.put(kGiorno, String(nTot + 1), { expirationTtl: 172800 });

    if (!INVIO_ATTIVO) return risposta({ ok: true, inviata: false }, 200, origin);
    const d = { nome: pulisci(dati.nome, 60), data: pulisci(dati.data, 20), ospiti: pulisci(dati.ospiti, 10), nazione: pulisci(dati.nazione, 40), preventivo: pulisci(dati.preventivo, 160), extra: pulisci(dati.extra, 160), note: pulisci(dati.note, 400) };
    const mail = emailConferma(d);
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: MITTENTE, replyTo: { name: 'Daniel Sportelli', email: 'info@danielsportelli.it' },
        to: [{ email }], subject: 'Cocktail Catering: abbiamo ricevuto la tua richiesta', htmlContent: mail.html, textContent: mail.testo }) });
    if (!r.ok) { console.error('Brevo: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200)); return risposta({ ok: false }, 502, origin); }
    return risposta({ ok: true }, 200, origin);
  }
};
