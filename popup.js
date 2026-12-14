const $ = id => document.getElementById(id);

const elenco = testo => testo.split(/[\n,]/).map(s => s.trim()).filter(Boolean);

function leggiModulo() {
  return {
    ogniMinuti: Number($('minuti').value) || 15,
    parole: elenco($('parole').value),
    soloImportanti: $('solo').checked,
    importanti: elenco($('importanti').value),
    silenzio: {
      attivo: $('silAttivo').checked,
      da: $('da').value || '22:00',
      a: $('a').value || '08:00',
      fineSettimana: $('weekend').checked
    },
    ripeti: $('ripeti').checked
  };
}

function aggiornaCampi() {
  $('boxImportanti').classList.toggle('spento', !$('solo').checked);
  const attivo = $('silAttivo').checked;
  $('boxOrari').classList.toggle('spento', !attivo);
  $('boxWeekend').classList.toggle('spento', !attivo);
}

async function carica() {
  const imp = await leggiImpostazioni();
  $('tutte').checked = !imp.soloImportanti;
  $('solo').checked = imp.soloImportanti;
  $('importanti').value = imp.importanti.join('\n');
  $('parole').value = imp.parole.join(', ');
  $('silAttivo').checked = imp.silenzio.attivo;
  $('da').value = imp.silenzio.da;
  $('a').value = imp.silenzio.a;
  $('weekend').checked = imp.silenzio.fineSettimana;
  $('minuti').value = String(imp.ogniMinuti);
  $('ripeti').checked = imp.ripeti;
  aggiornaCampi();
}

let timerSalva, timerEtichetta;
function salva() {
  aggiornaCampi();
  clearTimeout(timerSalva);
  timerSalva = setTimeout(async () => {
    await chrome.storage.local.set({ impostazioni: leggiModulo() });
    $('salvato').classList.add('visibile');
    clearTimeout(timerEtichetta);
    timerEtichetta = setTimeout(() => $('salvato').classList.remove('visibile'), 1500);
    mostraStato();
  }, 300);
}

const ore = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
function finoA(ms) {
  const d = new Date(ms), oggi = new Date();
  if (d.toDateString() === oggi.toDateString()) return 'fino alle ' + ore(ms);
  const giorno = d.toLocaleDateString('it-IT', { weekday: 'long' });
  return 'fino a ' + giorno + ' alle ' + ore(ms);
}

async function mostraStato() {
  const s = await chrome.runtime.sendMessage({ tipo: 'stato' });
  if (!s) return;

  // Pausa o silenzio in corso
  const fino = Math.max(s.pausaManualeFino || 0, s.silenzioFino || 0);
  $('rigaPausa').hidden = !fino;
  if (fino) {
    const ragione = s.pausaManualeFino && s.pausaManualeFino >= (s.silenzioFino || 0) ? 'In pausa' : 'Silenzio';
    $('testoPausa').textContent = ragione + ' ' + finoA(fino);
  }
  $('riprendi').hidden = !s.pausaManualeFino;

  // Ultimo controllo
  const u = s.ultimo, punto = $('puntoUltimo'), testo = $('testoUltimo');
  punto.className = 'punto';
  testo.className = '';
  if (!u) {
    testo.textContent = 'Nessun controllo ancora: il primo parte un minuto dopo l\'installazione.';
  } else if (u.stato === 'problema') {
    punto.classList.add('problema');
    testo.classList.add('problema-testo');
    testo.textContent = 'Alle ' + ore(u.quando) + ' non sono riuscito a controllare: ' + u.spiegazione + '.';
  } else {
    punto.classList.add('ok');
    const n = u.trovate || 0;
    const ignorate = Math.max(0, (u.nonLette || 0) - n);
    testo.textContent = 'Ultimo controllo alle ' + ore(u.quando) + ': ' +
      (n === 0 ? 'niente da vedere.' : (n === 1 ? '1 chat da vedere' : n + ' chat da vedere') + (u.mostrate ? ', avviso mostrato.' : ', già segnalate prima.')) +
      ' Ho letto ' + (u.righe || 0) + ' chat' +
      (ignorate ? ', ' + ignorate + (ignorate === 1 ? ' non letta ignorata' : ' non lette ignorate') + ' dalle tue regole (gruppo senza citazione o persona fuori lista)' : '') + '.' +
      (u.parziale ? ' Ho letto solo una parte della lista.' : '');
  }
}

function esito(testo, problema) {
  $('esito').textContent = testo;
  $('esito').className = 'esito' + (problema ? ' problema' : '');
}

$('controlla').addEventListener('click', async () => {
  const b = $('controlla');
  b.disabled = true; b.textContent = 'Controllo...'; esito('');
  const r = await chrome.runtime.sendMessage({ tipo: 'controlla' });
  b.disabled = false; b.textContent = 'Controlla adesso';
  if (!r) esito('Nessuna risposta dall\'estensione.', true);
  else if (r.stato === 'problema') esito('Non riesco a controllare: ' + r.spiegazione + '.', true);
  else if (r.stato === 'avviso') esito('Fatto: avviso mostrato (' + r.mostrate + (r.mostrate === 1 ? ' chat).' : ' chat).'));
  else esito('Niente da vedere.');
  mostraStato();
});

$('prova').addEventListener('click', async () => {
  const r = await chrome.runtime.sendMessage({ tipo: 'prova' });
  $('esitoProva').textContent = !r
    ? 'Nessuna risposta dall\'estensione.'
    : r.permesso === 'denied'
      ? 'Chrome ha le notifiche disattivate per questa estensione.'
      : 'Inviato. Lo vedi in alto a destra dello schermo, come notifica di Google Chrome? Se no: Impostazioni di Sistema, Notifiche, Google Chrome (e "Non disturbare" spento).';
});

$('pausa1').addEventListener('click', async () => { await chrome.runtime.sendMessage({ tipo: 'pausa', minuti: 60 }); esito(''); mostraStato(); });
$('pausaDomani').addEventListener('click', async () => { await chrome.runtime.sendMessage({ tipo: 'pausa', finoDomani: true }); esito(''); mostraStato(); });
$('riprendi').addEventListener('click', async () => { await chrome.runtime.sendMessage({ tipo: 'riprendi' }); esito(''); mostraStato(); });

document.querySelectorAll('input, textarea, select').forEach(e => {
  e.addEventListener('change', salva);
  if (e.tagName === 'TEXTAREA' || e.type === 'text') e.addEventListener('input', salva);
});

carica().then(mostraStato);
