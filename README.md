# Avvisi WhatsApp Web

Estensione per Chrome che tiene d'occhio WhatsApp Web al posto tuo. Ogni 5 minuti controlla la lista delle chat e ti manda una notifica solo se c'è qualcosa che merita la tua attenzione. Se non c'è niente, resta zitta e non ti toglie nemmeno un secondo.

## Cosa fa

- Ogni 5 minuti legge la lista delle chat nella scheda di WhatsApp Web.
- Ti avvisa se ci sono persone che ti hanno scritto in privato e non hai ancora letto.
- Nei gruppi ti avvisa solo quando ti citano con la chiocciola o quando compare una parola che scegli tu, di solito il tuo nome.
- La notifica ha in grassetto il totale, per esempio "8 messaggi da leggere", e sotto i nomi di chi ti ha scritto. Nei gruppi vedi il nome di chi ti ha citato, non quello del gruppo.
- Se non c'è niente da leggere non arriva nessuna notifica, e la stessa chat non ti riavvisa finché non arriva qualcosa di nuovo.

Dal pannello, cliccando l'icona dell'estensione, puoi:

- controllare subito, senza aspettare i 5 minuti;
- mandarti una notifica di prova per vedere come appare;
- mettere in pausa per 1 ora o fino a domani;
- scegliere ogni quanto controllare: 5, 10, 15, 30 o 60 minuti;
- avvisarti solo per le persone che indichi tu;
- impostare le ore di silenzio, anche per il fine settimana;
- usare il pulsante "Ricordamelo tra 1 ora" direttamente sulla notifica.

## Come installarla

1. Scarica il progetto: su questa pagina clicca il pulsante verde Code, poi Download ZIP.
2. Fai doppio clic sul file ZIP per decomprimerlo.
3. In Chrome scrivi `chrome://extensions` nella barra degli indirizzi e premi invio.
4. Attiva Modalità sviluppatore, in alto a destra.
5. Clicca Carica estensione non pacchettizzata e scegli la cartella decompressa, quella che contiene il file `manifest.json`.
6. Apri `web.whatsapp.com`, accedi con il QR code se serve e lascia la scheda aperta. Poi clicca l'icona dell'estensione, scrivi il tuo nome nel campo dei gruppi e premi "Invia avviso di prova".

Per disattivarla vai su `chrome://extensions` e spegni l'interruttore.

Provata su Chrome.

## Limiti

- WhatsApp Web deve restare aperto in una scheda di Chrome, anche in secondo piano, e il computer deve essere acceso. Se chiudi la scheda l'estensione non ha niente da controllare e te lo dice nel pannello.
- Chrome deve poter mostrare le notifiche. Su Mac e Windows controlla che nelle impostazioni del sistema siano attive per Chrome.
- WhatsApp Web si può aprire in una sola finestra alla volta. Se compare "Usa qui", l'estensione lo segnala invece di leggere la lista.
- Se WhatsApp cambia la struttura della pagina, l'estensione può smettere di riconoscere le chat. In quel caso apri una segnalazione nella sezione Issues di questa pagina.
- Il conteggio segue quello che WhatsApp mostra come non letto. I messaggi dei gruppi si contano uno per ogni citazione.

## Privacy

L'estensione non raccoglie dati e non fa richieste di rete. Agisce solo su `web.whatsapp.com`, legge soltanto la lista delle chat che hai davanti e non apre i messaggi. Le tue impostazioni restano nel tuo browser. Il codice è di pochi file e lo puoi leggere tutto.

Non è affiliata a WhatsApp né a Meta.

## Licenza

MIT. Puoi usarla, modificarla e condividerla.
