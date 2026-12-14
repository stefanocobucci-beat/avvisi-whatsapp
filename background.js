importScripts('impostazioni.js', 'leggi-chat.js');

const MAX_RIGHE_IN_AVVISO = 5;    // oltre questo numero scrive "+ altri N"

const INDIRIZZO = 'https://web.whatsapp.com/*';
const ALLARME = 'controllo-whatsapp';
const ALLARME_FINE_PAUSA = 'fine-pausa-whatsapp';
const AVVISO = 'avviso-whatsapp';
const TITOLO_PULSANTE = 'Avvisi WhatsApp';
const ORA = 60 * 60 * 1000;

// ---- Allarmi ----------------------------------------------------------------------------
// L'allarme sopravvive al riavvio del service worker: lo ricreo solo se manca o se e' cambiato l'intervallo.
async function programmaControllo(minuti, forza) {
  const a = await chrome.alarms.get(ALLARME);
  if (!a || forza || a.periodInMinutes !== minuti) {
    chrome.alarms.create(ALLARME, { delayInMinutes: 1, periodInMinutes: minuti });
  }
}
leggiImpostazioni().then(i => programmaControllo(i.ogniMinuti, false));
function eAnteriore(versione, limite) {
  const v = String(versione).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < limite.length; i++) {
    if ((v[i] || 0) !== limite[i]) return (v[i] || 0) < limite[i];
  }
  return false;
}
chrome.runtime.onInstalled.addListener(async (dettagli) => {
  // Le versioni prima della 1.4.0 avevano come parola di prova "Stefano": chi arriva da li' non deve perderla.
  // Un normale ricaricamento dell'estensione (stessa versione) non tocca nulla.
  const prima = dettagli && dettagli.reason === 'update' ? (dettagli.previousVersion || '') : '';
  if (prima && eAnteriore(prima, [1, 4, 0])) {
    const { impostazioni } = await chrome.storage.local.get('impostazioni');
    if (!impostazioni) await chrome.storage.local.set({ impostazioni: { parole: ['Stefano'] } });
  }
  leggiImpostazioni().then(i => programmaControllo(i.ogniMinuti, true));
});
chrome.storage.onChanged.addListener((cambi, area) => {
  if (area === 'local' && cambi.impostazioni) {
    leggiImpostazioni().then(i => programmaControllo(i.ogniMinuti, false));
  }
});
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === ALLARME || a.name === ALLARME_FINE_PAUSA) controlla(false);
});

// ---- Pausa e orari di silenzio -----------------------------------------------------------
const inMinuti = hhmm => {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

function inSilenzio(imp, quando) {
  const s = imp.silenzio;
  if (!s.attivo) return false;
  const giorno = quando.getDay(); // 0 domenica, 6 sabato
  if (s.fineSettimana && (giorno === 0 || giorno === 6)) return true;
  const min = quando.getHours() * 60 + quando.getMinutes();
  const da = inMinuti(s.da), a = inMinuti(s.a);
  if (da === a) return false;
  return da < a ? (min >= da && min < a) : (min >= da || min < a);
}

// Se adesso siamo in pausa (fatta a mano o per orario) restituisce quando finisce, altrimenti null.
function trovaFinePausa(imp, adesso, pausaFino) {
  let t = adesso, inPausa = false;
  for (let guardia = 0; guardia < 6000; guardia++) {
    if (pausaFino && t < pausaFino) { t = pausaFino; inPausa = true; continue; }
    if (inSilenzio(imp, new Date(t))) { t += 60000; inPausa = true; continue; }
    break;
  }
  return inPausa ? t : null;
}

const oraDi = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

function segnaPausa(fino) {
  chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
  chrome.action.setBadgeText({ text: 'zz' });
  chrome.action.setTitle({ title: TITOLO_PULSANTE + ': in pausa fino alle ' + oraDi(fino) });
}

async function impostaPausa(fino) {
  await chrome.storage.local.set({ pausaFino: fino });
  chrome.alarms.create(ALLARME_FINE_PAUSA, { when: fino });
  segnaPausa(fino);
}

async function riprendi() {
  await chrome.storage.local.remove('pausaFino');
  chrome.alarms.clear(ALLARME_FINE_PAUSA);
  tuttoOk();
  await aggiornaBadgePausa();
}

// Rimette il segnale "zz" se, nonostante un controllo a mano, siamo ancora in pausa.
async function aggiornaBadgePausa() {
  const imp = await leggiImpostazioni();
  const { pausaFino = 0 } = await chrome.storage.local.get('pausaFino');
  const fine = trovaFinePausa(imp, Date.now(), pausaFino);
  if (fine) segnaPausa(fine);
}

function domaniMattina(imp) {
  const [h, m] = (imp.silenzio.a || '08:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

// ---- Avviso -----------------------------------------------------------------------------
// Chi ti ha scritto: il nome della persona. Nei gruppi solo chi ti ha citato o ha scritto la parola,
// senza il nome del gruppo (il gruppo compare solo se non si riesce a leggere chi e').
function nomePersona(v) {
  return v.tipo === 'privata' ? v.nome : (v.nome || v.gruppo);
}

// Quanti messaggi: nelle chat private il numero che mostra WhatsApp; nei gruppi 1 per ogni citazione
// (di quante ce ne siano davvero WhatsApp non lo dice).
function quantiMessaggi(v) {
  if (v.tipo === 'privata' && v.conteggio) return parseInt(v.conteggio, 10) || 1;
  return 1;
}

async function mostraAvviso(voci) {
  const totale = voci.reduce((somma, v) => somma + quantiMessaggi(v), 0);
  const nomi = [...new Set(voci.map(nomePersona))];
  const righe = nomi.slice(0, MAX_RIGHE_IN_AVVISO);
  if (nomi.length > MAX_RIGHE_IN_AVVISO) righe.push('+ altri ' + (nomi.length - MAX_RIGHE_IN_AVVISO));
  await chrome.notifications.clear(AVVISO);
  await chrome.notifications.create(AVVISO, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    // Il titolo e' la riga in grassetto dell'avviso; sotto, i nomi.
    title: totale === 1 ? '1 messaggio da leggere' : totale + ' messaggi da leggere',
    message: righe.join('\n'),
    priority: 2,
    requireInteraction: true,
    buttons: [{ title: 'Ricordamelo tra 1 ora' }]
  });
}

// Avviso di prova: serve a capire se il problema e' nelle notifiche (Mac, Chrome) o nei messaggi.
async function avvisoDiProva() {
  const permesso = await chrome.notifications.getPermissionLevel();
  await chrome.notifications.clear('avviso-prova');
  await chrome.notifications.create('avviso-prova', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'Avvisi WhatsApp: prova',
    message: 'Se vedi questo avviso, le notifiche funzionano.',
    priority: 2
  });
  return { permesso };
}

// Clic sull'avviso: porta in primo piano la scheda di WhatsApp Web.
chrome.notifications.onClicked.addListener(async id => {
  if (id !== AVVISO) return;
  const [scheda] = await chrome.tabs.query({ url: INDIRIZZO });
  if (scheda) {
    await chrome.tabs.update(scheda.id, { active: true });
    await chrome.windows.update(scheda.windowId, { focused: true });
  }
  chrome.notifications.clear(id);
});

// "Ricordamelo tra 1 ora": pausa di un'ora, poi riecco le stesse chat (anche se gia' segnalate).
async function ricordamelo() {
  await chrome.storage.local.set({ visti: {} });
  await impostaPausa(Date.now() + ORA);
  chrome.notifications.clear(AVVISO);
}
chrome.notifications.onButtonClicked.addListener((id, indice) => {
  if (id === AVVISO && indice === 0) ricordamelo();
});

// ---- Controllo --------------------------------------------------------------------------
function problema(motivo, spiegazione) {
  chrome.action.setBadgeBackgroundColor({ color: '#c0392b' });
  chrome.action.setBadgeText({ text: '!' });
  chrome.action.setTitle({ title: TITOLO_PULSANTE + ': ' + spiegazione });
  chrome.storage.local.set({ ultimo: { quando: Date.now(), stato: 'problema', spiegazione } });
  return { stato: 'problema', motivo, spiegazione };
}

function spiegaMotivo(motivo) {
  switch (motivo) {
    case 'altra-finestra': return 'WhatsApp Web dice di essere aperto in un\'altra finestra: nella scheda di WhatsApp clicca "Usa qui"';
    case 'accesso': return 'WhatsApp Web chiede di collegare di nuovo il telefono (codice QR): rifai l\'accesso nella scheda di WhatsApp';
    case 'caricamento': return 'WhatsApp Web sta ancora caricando: riprova fra qualche secondo';
    case 'scheda-non-leggibile': return 'non riesco a leggere la scheda di WhatsApp Web';
    default: return 'la scheda di WhatsApp Web non mostra la lista delle chat: aprila e controlla cosa mostra';
  }
}

function tuttoOk() {
  chrome.action.setBadgeText({ text: '' });
  chrome.action.setTitle({ title: TITOLO_PULSANTE });
}

const normalizza = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const eImportante = (nome, lista) => {
  const n = normalizza(nome);
  return lista.some(x => { const k = normalizza(x); return k && n.includes(k); });
};

// Chrome non deve mai sospendere la scheda di WhatsApp Web: se la sospende, i controlli saltano.
async function proteggiSchede() {
  const schede = await chrome.tabs.query({ url: INDIRIZZO });
  for (const s of schede) {
    if (s.autoDiscardable !== false) chrome.tabs.update(s.id, { autoDiscardable: false }).catch(() => {});
  }
}
proteggiSchede();
chrome.tabs.onUpdated.addListener((id, info, scheda) => {
  if (info.status === 'complete' && scheda.url && scheda.url.startsWith('https://web.whatsapp.com/')) {
    chrome.tabs.update(id, { autoDiscardable: false }).catch(() => {});
  }
});

async function controlla(manuale) {
  const imp = await leggiImpostazioni();

  if (!manuale) {
    const { pausaFino = 0 } = await chrome.storage.local.get('pausaFino');
    const fine = trovaFinePausa(imp, Date.now(), pausaFino);
    if (fine) {
      chrome.alarms.create(ALLARME_FINE_PAUSA, { when: fine + 1000 });
      segnaPausa(fine);
      return { stato: 'pausa', fino: fine };
    }
    if (pausaFino) chrome.storage.local.remove('pausaFino');
  }

  const schede = await chrome.tabs.query({ url: INDIRIZZO });
  if (!schede.length) return problema('nessuna-scheda', 'WhatsApp Web non è aperto in nessuna scheda');
  const attive = schede.filter(s => !s.discarded);
  if (!attive.length) return problema('scheda-sospesa', 'la scheda di WhatsApp Web è stata sospesa da Chrome');

  // Se WhatsApp Web e' aperto in piu' schede, vale la prima che mostra la lista delle chat.
  let risultato = null, motivoProblema = 'nessun-risultato';
  for (const scheda of attive) {
    if (scheda.autoDiscardable !== false) chrome.tabs.update(scheda.id, { autoDiscardable: false }).catch(() => {});
    try {
      const [esito] = await chrome.scripting.executeScript({
        target: { tabId: scheda.id },
        func: leggiChat,
        args: [imp.parole]
      });
      const r = esito && esito.result;
      if (r && r.ok) { risultato = r; break; }
      motivoProblema = r ? r.motivo : 'nessun-risultato';
    } catch (e) {
      motivoProblema = 'scheda-non-leggibile';
    }
  }
  if (!risultato) return problema(motivoProblema, spiegaMotivo(motivoProblema));

  if (risultato.parziale) {
    chrome.action.setBadgeBackgroundColor({ color: '#c0392b' });
    chrome.action.setBadgeText({ text: '!' });
    chrome.action.setTitle({ title: TITOLO_PULSANTE + ': la lista chat è scorsa in basso, ho letto solo una parte' });
  } else {
    tuttoOk();
    if (manuale) await aggiornaBadgePausa();
  }

  // Filtro "persone importanti": vale solo per le chat private. Nei gruppi contano citazione e nome.
  const voci = imp.soloImportanti
    ? risultato.voci.filter(v => v.tipo !== 'privata' || eImportante(v.nome, imp.importanti))
    : risultato.voci;

  // Cosa era gia' stato segnalato: salvo solo impronte, mai nomi o testi dei messaggi.
  const { visti = {} } = await chrome.storage.local.get('visti');
  const attuali = {};
  voci.forEach(v => { attuali[v.chiave] = true; });
  const daMostrare = (manuale || imp.ripeti) ? voci : voci.filter(v => !visti[v.chiave]);
  await chrome.storage.local.set({
    visti: attuali,
    ultimo: {
      quando: Date.now(),
      stato: daMostrare.length ? 'avviso' : 'silenzio',
      righe: risultato.righe,
      gruppi: risultato.gruppi,
      nonLette: risultato.nonLette,
      trovate: voci.length,
      mostrate: daMostrare.length,
      parziale: !!risultato.parziale
    }
  });

  if (daMostrare.length) {
    await mostraAvviso(daMostrare);
    return { stato: 'avviso', mostrate: daMostrare.length };
  }
  return { stato: 'silenzio', trovate: voci.length };
}

// ---- Dialogo con il pannello (popup) ------------------------------------------------------
async function statoAttuale() {
  const imp = await leggiImpostazioni();
  const { pausaFino = 0, ultimo = null } = await chrome.storage.local.get(['pausaFino', 'ultimo']);
  const adesso = Date.now();
  return {
    ultimo,
    pausaManualeFino: pausaFino > adesso ? pausaFino : null,
    silenzioFino: inSilenzio(imp, new Date(adesso)) ? trovaFinePausa(imp, adesso, 0) : null
  };
}

chrome.runtime.onMessage.addListener((m, mittente, rispondi) => {
  (async () => {
    if (m.tipo === 'controlla') return rispondi(await controlla(true));
    if (m.tipo === 'stato') return rispondi(await statoAttuale());
    if (m.tipo === 'prova') return rispondi(await avvisoDiProva());
    if (m.tipo === 'pausa') {
      const imp = await leggiImpostazioni();
      await impostaPausa(m.finoDomani ? domaniMattina(imp) : Date.now() + (m.minuti || 60) * 60000);
      return rispondi(await statoAttuale());
    }
    if (m.tipo === 'riprendi') { await riprendi(); return rispondi(await statoAttuale()); }
    rispondi(null);
  })().catch(e => rispondi({ errore: String(e) }));
  return true;
});
