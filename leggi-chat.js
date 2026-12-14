// Legge la lista chat di WhatsApp Web e restituisce solo cio' che merita un avviso.
// Gira DENTRO la pagina di WhatsApp Web, quindi deve restare autonoma: niente variabili esterne.
// Non apre nessuna chat e non tocca nulla: legge e basta (cosi' i messaggi restano "non letti").
async function leggiChat(nomi) {
  const attesa = ms => new Promise(r => setTimeout(r, ms));
  const pulisci = s => (s || '').replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim();
  const impronta = s => {
    let h = 5381;
    for (const c of s) h = ((h << 5) + h + c.codePointAt(0)) | 0;
    return (h >>> 0).toString(36);
  };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const pannello = document.querySelector('#pane-side');
  if (!pannello) {
    // La lista chat non c'e': capisco almeno cosa sta mostrando la pagina, per dirtelo con parole chiare.
    const testoPagina = (document.body ? document.body.innerText : '').toLowerCase();
    let motivo = 'lista-non-trovata';
    if (/un['’]altra finestra|usa qui|another window|use here/.test(testoPagina)) motivo = 'altra-finestra';
    else if (/codice qr|qr code|scansiona|scan the/.test(testoPagina) || document.querySelector('canvas[aria-label]')) motivo = 'accesso';
    else if (/caricamento|loading|crittografia end-to-end/.test(testoPagina)) motivo = 'caricamento';
    return { ok: false, motivo };
  }

  // La lista di WhatsApp disegna solo le chat visibili. Se e' scrollata verso il basso,
  // le chat piu' recenti (in cima) non sono nella pagina: si torna su, si legge, si rimette a posto.
  const indiceMinimo = () => {
    const indici = [...pannello.querySelectorAll('[data-chatlist-index]')]
      .map(e => Number(e.getAttribute('data-chatlist-index')))
      .filter(n => Number.isFinite(n));
    return indici.length ? Math.min(...indici) : null;
  };
  const posizione = pannello.scrollTop;
  let parziale = false;
  if (indiceMinimo() !== 0) {
    pannello.scrollTop = 0;
    for (let i = 0; i < 8 && indiceMinimo() !== 0; i++) await attesa(250);
    parziale = indiceMinimo() !== 0;
  }

  const riconosciNome = (nomi || []).map(n => n.trim()).filter(Boolean);
  const reNomi = riconosciNome.length
    ? new RegExp('(?<![\\p{L}\\p{N}])(?:' + riconosciNome.map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'iu')
    : null;

  const righe = [...pannello.querySelectorAll('[role="row"]')];
  const voci = [];
  let gruppi = 0;
  let nonLette = 0;   // tutte le chat con qualcosa di non letto, prima di applicare le regole

  // Nel titolo di una chat con messaggi non letti WhatsApp mette anche un testo nascosto
  // ("4 messaggi non letti") che, letto cosi' com'e', si appiccica al nome. Qui prendo solo il nome.
  const reNonLetti = /\d*\s*(messaggi|messaggio)\s+non\s+lett[oi]|unread\s+messages?|non lett[oi]/i;
  const nomeChat = riga => {
    const t = riga.querySelector('[data-testid="cell-frame-title"]');
    if (!t) return '';
    for (const e of t.querySelectorAll('[title]')) {           // 1) l'attributo title col nome esatto
      const v = pulisci(e.getAttribute('title'));
      if (v && !reNonLetti.test(v)) return v;
    }
    const pezzi = [...t.querySelectorAll('*')]                 // 2) i testi singoli, scartando quello dei non letti
      .filter(e => e.children.length === 0)
      .map(e => pulisci(e.textContent))
      .filter(v => v && !reNonLetti.test(v));
    if (pezzi.length) return pezzi.join(' ');
    return pulisci(t.textContent).replace(/^\d*\s*(messaggi|messaggio)\s+non\s+lett[oi]\s*/i, '');  // 3) testo unico: tolgo l'inizio
  };

  for (const riga of righe) {
    const titolo = nomeChat(riga);
    if (!titolo) continue;

    const badge = riga.querySelector(
      '[data-testid="icon-unread-count"], [aria-label*="non lett"], [aria-label*="unread"]'
    );
    const citato = !!riga.querySelector(
      '[data-testid="icon-mentions"], [aria-label*="menzion"], [aria-label*="mention"]'
    );

    // Un gruppo si riconosce dall'anteprima "Nome: messaggio", dove i due punti sono uno span a se'.
    // Se il riconoscimento sbaglia, sbaglia nel verso sicuro: una chat privata non ha quello span,
    // quindi non viene mai scambiata per gruppo (e quindi non puo' perdersi); un gruppo non riconosciuto
    // ti avvisa di piu', non di meno.
    const anteprima = riga.querySelector('[data-testid="cell-frame-secondary"]');
    const separatore = anteprima
      ? [...anteprima.querySelectorAll('span')].find(s => s.children.length === 0 && s.textContent.trim() === ':')
      : null;
    const eGruppo = !!separatore;
    if (eGruppo) gruppi++;

    if (!badge && !citato) continue;
    nonLette++;

    const numero = badge ? (pulisci(badge.textContent) || '1') : '1';

    if (!eGruppo) {
      voci.push({
        tipo: 'privata',
        nome: titolo,
        gruppo: null,
        conteggio: badge && /^\d+\+?$/.test(pulisci(badge.textContent)) ? pulisci(badge.textContent) : null,   // solo se e' proprio un numero
        chiave: impronta(['p', titolo, numero, pulisci(anteprima?.textContent)].join('|'))
      });
      continue;
    }

    const mittente = pulisci(separatore.previousElementSibling?.textContent) || null;
    const testo = pulisci(separatore.nextElementSibling?.textContent);
    const tuoNome = !!reNomi && reNomi.test(testo);
    if (!citato && !tuoNome) continue;

    voci.push({
      tipo: citato ? 'gruppo-citato' : 'gruppo-nome',
      nome: mittente,
      gruppo: titolo,
      chiave: impronta(['g', titolo, numero, testo].join('|'))
    });
  }

  if (posizione > 0) pannello.scrollTop = posizione;

  if (!righe.length) return { ok: false, motivo: 'nessuna-chat-visibile' };
  return { ok: true, parziale, righe: righe.length, gruppi, nonLette, voci };
}
