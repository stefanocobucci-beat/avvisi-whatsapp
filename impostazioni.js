// Impostazioni condivise tra il motore (background.js) e il pannello (popup.js).
// Si cambiano dal pannello che si apre cliccando l'icona dell'estensione.
const PREDEFINITE = {
  ogniMinuti: 5,
  parole: [],                     // nei gruppi conta anche un messaggio che contiene una di queste parole (es. il tuo nome)
  soloImportanti: false,          // true: tra le chat private avvisa solo per le persone della lista
  importanti: [],
  silenzio: { attivo: false, da: '22:00', a: '08:00', fineSettimana: false },
  ripeti: false                   // false: la stessa chat non ti riavvisa finche' non arriva qualcosa di nuovo
};

async function leggiImpostazioni() {
  const { impostazioni = {} } = await chrome.storage.local.get('impostazioni');
  return {
    ...PREDEFINITE,
    ...impostazioni,
    silenzio: { ...PREDEFINITE.silenzio, ...(impostazioni.silenzio || {}) }
  };
}
