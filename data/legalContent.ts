// ================================================================
// PharmaVia — Legal Content
// Titolare: Enisa Abazaj • P.IVA IT02695860391
// Via Giannello 9, 48124 Ravenna (RA) • supporto@pharmavia.it
// Ultimo aggiornamento: 24 Luglio 2026
// ================================================================

export const LEGAL_CONTENT = {
  impressum: {
    title: "Impressum / Note Legali",
    content: `PharmaVia
Titolare dell'attività: Enisa Abazaj
Imprenditrice individuale
P.IVA: IT02695860391
Camera di Commercio di Ravenna
[REA: RA-XXXXXX — da inserire dopo registrazione]

SEDE LEGALE E OPERATIVA
Via Giannello 9
48124 Ravenna (RA), Italia

CONTATTI
Email: supporto@pharmavia.it
PEC: supporto@pharmavia.it

HOSTING E INFRASTRUTTURA
• Vercel Inc. (frontend / CDN) — rete Edge con nodi UE
• Supabase Inc. (database, autenticazione) — server EU (Irlanda / Francoforte)
• Bunny.net d.o.o. (distribuzione font) — Slovenia (UE)

Tutti i dati sanitari degli utenti sono trattati esclusivamente all'interno dell'Unione Europea.

GESTIONE PAGAMENTI
• Stripe Payments Europe, Ltd.
  1 Grand Canal Street Lower, Grand Canal Dock, Dublino D02 H210, Irlanda
PharmaVia NON memorizza dati di carte di credito o di pagamento.

PROPRIETÀ INTELLETTUALE
Tutti i contenuti, il codice, il design e il marchio "PharmaVia" sono di proprietà di Enisa Abazaj e protetti dalla normativa italiana ed europea sul diritto d'autore e la proprietà intellettuale. Ogni riproduzione non autorizzata è vietata.

DISCLAIMER MEDICO
PharmaVia è uno strumento di supporto alla gestione terapeutica a uso personale. Non è un dispositivo medico ai sensi del Regolamento UE 2017/745 (MDR) e non sostituisce il parere di medici, farmacisti o altri professionisti sanitari.

Per comunicazioni: supporto@pharmavia.it`
  },

  privacy: {
    title: "Informativa sulla Privacy",
    content: `INFORMATIVA SUL TRATTAMENTO DEI DATI PERSONALI
ai sensi dell'Art. 13 del Regolamento UE 2016/679 (GDPR)
e del D.Lgs. 196/2003 come modificato dal D.Lgs. 101/2018

Ultimo aggiornamento: 24 Luglio 2026

1. TITOLARE DEL TRATTAMENTO

Enisa Abazaj — PharmaVia
P.IVA: IT02695860391
Via Giannello 9, 48124 Ravenna (RA), Italia
Email: supporto@pharmavia.it
PEC: supporto@pharmavia.it

2. TIPOLOGIE DI DATI TRATTATI

A) Dati identificativi e di contatto
— Nome e cognome (obbligatorio)
— Indirizzo email (obbligatorio)
— Numero di telefono (facoltativo)
— Codice fiscale (obbligatorio per verifica età 18+; non comunicato a terzi)
— Foto profilo (facoltativa)
— Indirizzo di consegna (facoltativo, solo Hub Patient con servizio domiciliare)
— Numero carta fedeltà farmacia (facoltativo)

B) Dati relativi alla salute — Categorie particolari (Art. 9 GDPR)
Trattati esclusivamente sulla base del consenso esplicito prestato in fase di registrazione:
— Farmaci assunti: nome, dosaggio, orari e frequenze di somministrazione
— Parametri vitali: pressione arteriosa, glicemia, peso corporeo, temperatura
— Storico aderenza: dosi confermate, saltate, dimenticate
— Scorte dei farmaci (dosi rimanenti)

C) Dati tecnici (raccolti automaticamente)
— Indirizzo IP (trattato dai provider di hosting; non memorizzato da PharmaVia)
— Timestamp di accesso e azioni nell'app
— Tipo di dispositivo / browser (per funzionamento del servizio)
— Token di sessione JWT (memorizzato in LocalStorage del browser dell'utente)

D) Dati finanziari (trattati da Stripe, non da PharmaVia)
— PharmaVia conserva solo identificativo cliente Stripe e identificativo abbonamento.
— PharmaVia NON memorizza dati di carte di credito o strumenti di pagamento.

3. FINALITÀ E BASI GIURIDICHE

3.1 — Erogazione del servizio di gestione terapie
Base giuridica: Consenso esplicito (Art. 9, par. 2, lett. a GDPR) per dati sanitari; esecuzione contratto (Art. 6, par. 1, lett. b) per dati identificativi.

3.2 — Notifiche push cliniche (promemoria dosi, avvisi caregiver)
Base giuridica: Consenso (Art. 6, par. 1, lett. a GDPR). Revocabile in qualsiasi momento.

3.3 — Monitoraggio da parte di caregiver autorizzati
Base giuridica: Consenso esplicito dell'interessato (Art. 9, par. 2, lett. a GDPR).

3.4 — Connessione alla Farmacia Hub e gestione refill
Base giuridica: Consenso esplicito e adempimento contrattuale (Art. 6, par. 1, lett. b GDPR).

3.5 — Gestione abbonamento e fatturazione
Base giuridica: Adempimento contrattuale (Art. 6, par. 1, lett. b); obbligo legale per dati fiscali (Art. 6, par. 1, lett. c).

3.6 — Verifica dell'età (18+) tramite codice fiscale
Base giuridica: Obbligo legale e tutela interessi vitali (Art. 6, par. 1, lett. c e d GDPR).

PharmaVia NON utilizza i dati per marketing, profilazione commerciale o pubblicità.

4. DPO — RESPONSABILE DELLA PROTEZIONE DEI DATI

Al momento, data la dimensione ridotta dell'attività (servizio locale a Ravenna, numero limitato di utenti), non è stato nominato un DPO ai sensi dell'Art. 37 GDPR. La nomina diventa obbligatoria se il trattamento dei dati sanitari raggiungerà una scala significativa come definito dalle linee guida EDPB. PharmaVia monitora costantemente questa condizione.
Contatto privacy: supporto@pharmavia.it

5. DESTINATARI E RESPONSABILI ESTERNI

5.1 Soggetti autorizzati dall'utente
— Caregiver: condivisione volontaria tramite codice di accoppiamento. Alla revoca, il caregiver perde immediatamente ogni accesso (Row-Level Security). I dati sanitari restano sull'account del paziente.
— Farmacia Hub: l'utente si connette su esplicita richiesta. La farmacia accede a nome, email e richieste di refill. Disconnessione disponibile in qualsiasi momento.

5.2 Fornitori tecnici (Responsabili del trattamento — Art. 28 GDPR)

• Supabase Inc. — hosting database e autenticazione
  Server: Unione Europea (Irlanda / Francoforte)
  Privacy: https://supabase.com/privacy

• Stripe Payments Europe, Ltd. — gestione pagamenti
  Sede: Irlanda (Unione Europea)
  Privacy: https://stripe.com/it/privacy

• Bunny.net d.o.o. — distribuzione font tipografici (no cookie, no tracking)
  Sede: Slovenia (Unione Europea)
  Privacy: https://bunny.net/privacy

• OpenStreetMap Foundation (OSMF) — tile cartografiche
  Quando l'utente visualizza la mappa nella sezione Farmacie, l'indirizzo IP viene trasmesso ai server OSMF per scaricare le tile. Nessun dato personale aggiuntivo è condiviso.
  Privacy: https://wiki.osmfoundation.org/wiki/Privacy_Policy

• Vercel Inc. — hosting frontend e CDN
  Trasferimenti extra-UE coperti da Clausole Contrattuali Standard (SCC — Art. 46 GDPR).
  Privacy: https://vercel.com/legal/privacy-policy

5.3 Autorità giudiziarie o amministrative
Solo se richiesto da obblighi di legge.

PharmaVia NON vende, NON cede e NON trasferisce dati a terzi per scopi commerciali o pubblicitari.

6. TRASFERIMENTI EXTRA-UE

Supabase EU, Stripe EU e Bunny.net operano interamente nell'UE. Vercel può elaborare dati tecnici su nodi extra-UE coperti da SCC (Art. 46 GDPR). OSMF (UK) è coperto dalla decisione di adeguatezza UE-UK.

7. PERIODO DI CONSERVAZIONE

• Dati sanitari e di account: conservati per tutta la durata dell'account attivo. Alla cancellazione: rimossi dai server attivi immediatamente, dai backup entro 30 giorni.
• Registro del consenso: 5 anni dalla prestazione del consenso.
• Dati fiscali e di fatturazione (Stripe): 10 anni (D.P.R. 600/1973, D.Lgs. 127/2015).
• Log tecnici dei provider: 7–30 giorni secondo policy di ciascun provider.
• Dati condivisi con caregiver: alla revoca della connessione, il caregiver perde immediatamente ogni accesso. I dati restano sull'account del paziente fino alla sua eventuale cancellazione.

8. DIRITTI DELL'INTERESSATO (Artt. 15–22 GDPR)

• Accesso (Art. 15): copia dei dati trattati.
• Rettifica (Art. 16): disponibile in app (Profilo → Dati Personali).
• Cancellazione / Diritto all'oblio (Art. 17): disponibile in app (Profilo → Elimina Account).
• Limitazione (Art. 18): tramite richiesta email.
• Portabilità (Art. 20): download JSON in app (Profilo → Esporta i miei dati).
• Opposizione (Art. 21): tramite richiesta email.
• Revoca del consenso: in qualsiasi momento, senza effetti retroattivi.

Per tutte le richieste: supporto@pharmavia.it
Risposta entro 30 giorni (Art. 12 GDPR).

Reclamo: Garante per la Protezione dei Dati Personali
Piazza Venezia 11, 00187 Roma — www.garanteprivacy.it — garante@gpdp.it

9. SICUREZZA DEI DATI

— Crittografia a riposo (AES-256) su tutti i server Supabase (UE)
— Crittografia in transito (TLS 1.3)
— Row-Level Security (RLS): ogni utente accede esclusivamente ai propri dati
— Autenticazione con verifica email obbligatoria
— Accesso ai dati sanitari limitato ai soggetti esplicitamente autorizzati dall'utente

10. MINORI E RESTRIZIONE D'ETÀ

PharmaVia è destinata esclusivamente a persone di età pari o superiore a 18 anni. Il codice fiscale fornito in fase di registrazione viene verificato automaticamente per accertare il requisito d'età. Le registrazioni di minorenni sono bloccate. Non raccogliamo consapevolmente dati personali di minori.

11. MODIFICHE ALLA PRESENTE INFORMATIVA

Modifiche sostanziali saranno comunicate tramite notifica in-app con almeno 30 giorni di preavviso.`
  },

  terms: {
    title: "Termini e Condizioni",
    content: `TERMINI E CONDIZIONI DI UTILIZZO DI PHARMAVIA

Ultimo aggiornamento: 24 Luglio 2026

Utilizzando PharmaVia, l'utente accetta integralmente i presenti Termini e Condizioni.

1. TITOLARE DEL SERVIZIO

Enisa Abazaj — PharmaVia
P.IVA: IT02695860391
Via Giannello 9, 48124 Ravenna (RA), Italia
Email: supporto@pharmavia.it

2. DESCRIZIONE DEL SERVIZIO

PharmaVia è un'applicazione web progressiva (PWA) di supporto alla gestione delle terapie farmacologiche a uso personale, che consente di:
— Registrare farmaci, dosaggi e orari di assunzione
— Ricevere promemoria push per le dosi schedulate
— Monitorare parametri vitali (pressione, glicemia, peso, temperatura)
— Condividere selettivamente le informazioni terapeutiche con caregiver autorizzati
— Collegarsi a una Farmacia Hub per richieste di refill e comunicazioni operative
— Generare report PDF dell'aderenza terapeutica

AVVISO MEDICO IMPORTANTE:
PharmaVia NON è un dispositivo medico ai sensi del Regolamento UE 2017/745 (MDR). Il servizio NON sostituisce la valutazione, la diagnosi o la prescrizione di medici, farmacisti o altri professionisti sanitari. PharmaVia non è responsabile delle conseguenze derivanti da uso scorretto o da informazioni errate inserite dall'utente.

3. REQUISITI DI ACCESSO

— Età minima: 18 anni (verificata tramite codice fiscale in fase di registrazione)
— Residenza: territorio italiano
— L'utente è responsabile della sicurezza delle proprie credenziali di accesso

4. PIANI E PREZZI

Piano Gratuito — BASE PATIENT
— Gestione completa di farmaci, dosi e parametri vitali
— Promemoria push per le proprie dosi
— Storico aderenza e report PDF

Piano Caregiver Link — Abbonamento a pagamento
— 1,99 € / mese (IVA inclusa ove applicabile)
— oppure 19,90 € / anno (risparmio ~17%)
— Genera un Codice Paziente (PV-XXXXXXXX) per il monitoraggio remoto da parte di un caregiver
— Include tutte le funzionalità del piano gratuito

Piano Hub Patient — Gratuito su invito della farmacia
— Attivato dalla farmacia tramite licenza nominale
— Collegamento alla Farmacia Hub di riferimento per refill e offerte dedicate

5. DIRITTO DI RECESSO (Art. 52 D.Lgs. 206/2005)

I consumatori che acquistano l'abbonamento online hanno diritto di recedere entro 14 giorni dalla data del primo addebito, senza necessità di indicarne le ragioni.

Come esercitare il recesso:
Inviare email a supporto@pharmavia.it con oggetto:
"RECESSO ABBONAMENTO PHARMAVIA"
indicando nome completo e indirizzo email dell'account.

In caso di recesso tempestivo: rimborso integrale entro 14 giorni tramite metodo di pagamento originale. Decorso il periodo di recesso, la cancellazione produce effetto alla fine del periodo di fatturazione in corso.

6. CANCELLAZIONE E RIMBORSI

— L'abbonamento si rinnova automaticamente.
— Per cancellare: Profilo → Gestisci Abbonamento → Disdici.
— La cancellazione è effettiva alla scadenza del periodo già pagato.
— Non sono previsti rimborsi parziali per i periodi intermedi, salvo esercizio del diritto di recesso entro 14 giorni.

7. SERVIZIO CAREGIVER

— Il paziente autorizza il caregiver tramite codice di accoppiamento personale.
— I permessi (visualizzazione, conferma dosi, gestione terapia, gestione refill) sono configurabili e revocabili in qualsiasi momento.
— Alla revoca, il caregiver perde immediatamente ogni accesso ai dati del paziente.
— Richiede il piano Caregiver Link attivo.

8. SERVIZIO FARMACIA HUB

— La connessione avviene su esplicita richiesta dell'utente.
— La farmacia può visualizzare nome, email e richieste di refill del paziente; pubblicare offerte nella sezione Bacheca.
— La farmacia NON può inviare messaggi diretti ai singoli pazienti tramite l'app.
— La disconnessione è disponibile in qualsiasi momento da Profilo.

9. OBBLIGHI DELL'UTENTE

— Inserire dati corretti e aggiornati (farmaci, dosaggi, orari, vitali).
— Non utilizzare il servizio per scopi illeciti.
— Non condividere le proprie credenziali con terzi.

10. LIMITAZIONE DI RESPONSABILITÀ

Enisa Abazaj / PharmaVia non è responsabile per:
— Danni da mancata assunzione causata da malfunzionamenti tecnici o interruzioni del servizio
— Errori clinici conseguenti a dati errati inseriti dall'utente
— Perdita di dati a seguito di eventi eccezionali (attacchi informatici, forza maggiore)
— Contenuto o comportamento delle Farmacie Hub partner

La responsabilità massima di PharmaVia è limitata all'importo versato dall'utente negli ultimi 12 mesi.

11. PROPRIETÀ INTELLETTUALE

Tutti i contenuti, il codice, il design e il marchio "PharmaVia" sono di proprietà di Enisa Abazaj. È vietata la riproduzione o modifica non autorizzata.

12. LEGGE APPLICABILE E FORO COMPETENTE

Legge italiana. Per i consumatori: foro del luogo di residenza del consumatore (Art. 66-bis D.Lgs. 206/2005). Per i professionisti: Tribunale di Ravenna.

13. MODIFICHE AI TERMINI

Preavviso di 30 giorni tramite notifica in-app. L'utilizzo continuato costituisce accettazione.

Contatto: supporto@pharmavia.it`
  },

  accountDeletion: {
    title: "Diritti sull'Account e Dati",
    content: `DIRITTI SULL'ACCOUNT E PORTABILITÀ DEI DATI
ai sensi degli Artt. 15–22 del Regolamento UE 2016/679 (GDPR)

CANCELLAZIONE ACCOUNT — Art. 17 GDPR (Diritto all'oblio)

Puoi richiedere la cancellazione definitiva del tuo account direttamente dall'app:
Profilo → scorri in fondo → "Richiedi cancellazione account e dati"

Cosa succede alla cancellazione:
✓ Dati personali (profilo, farmaci, dosi, vitali, connessioni) rimossi dai server attivi immediatamente.
✓ Rimozione tecnica dai sistemi di backup entro 30 giorni.
✓ Connessioni con caregiver e farmacia Hub interrotte immediatamente.
✓ Dati fiscali Stripe conservati 10 anni come richiesto dalla legge italiana.
✗ Operazione irreversibile.

PORTABILITÀ DEI DATI — Art. 20 GDPR

Come scaricare i tuoi dati in formato JSON:
Profilo → sezione "Supporto & Legale" → "Esporta i miei dati"

Il file contiene: dati profilo, farmaci, storico dosi, vitali, connessioni attive.
(Non include dati finanziari Stripe, che restano su infrastruttura Stripe.)

ALTRI DIRITTI GDPR

• Accesso (Art. 15): copia dei dati trattati.
• Rettifica (Art. 16): Profilo → Dati Personali.
• Limitazione (Art. 18): tramite email a supporto@pharmavia.it.
• Opposizione (Art. 21): tramite email.
• Revoca del consenso: in qualsiasi momento.

Risposta entro 30 giorni dalla richiesta (Art. 12 GDPR).
Contatto: supporto@pharmavia.it

RECLAMO AL GARANTE
Garante per la Protezione dei Dati Personali
Piazza Venezia 11, 00187 Roma
www.garanteprivacy.it — garante@gpdp.it`
  },

  cookiePolicy: {
    title: "Cookie e Tecnologie",
    content: `INFORMATIVA SULL'USO DI COOKIE E TECNOLOGIE SIMILI

Ultimo aggiornamento: 24 Luglio 2026

NESSUN COOKIE DI PROFILAZIONE O MARKETING

PharmaVia NON utilizza cookie di profilazione, marketing o analytics.
Non sono presenti: Google Analytics, Facebook Pixel, Hotjar, Mixpanel o strumenti simili.

Non è necessario un banner di consenso ai cookie.

TECNOLOGIE UTILIZZATE

LocalStorage del browser (tecnico — necessario)
— "pharmavia-theme": preferenza tema chiaro/scuro
— Sessione Supabase: token JWT per mantenere la sessione senza ripetere il login
Questi dati non vengono trasmessi a terze parti. Nessun cookie viene impostato dal server.

TECNOLOGIE DI TERZE PARTI

• Font tipografici — Bunny.net (Slovenia, UE)
  Font Open Sans e Plus Jakarta Sans. Nessun cookie, nessun tracciamento.
  Privacy: https://bunny.net/privacy

• Mappe — OpenStreetMap / Leaflet (sezione Farmacie)
  Quando visualizzi la mappa, il tuo IP viene trasmesso ai server OSMF per scaricare le tile cartografiche. Nessun dato personale aggiuntivo è condiviso. Accettando i Termini di PharmaVia, acconsenti a questo trasferimento.
  Privacy: https://wiki.osmfoundation.org/wiki/Privacy_Policy

• Pagamenti — Stripe (pagina esterna stripe.com)
  Stripe utilizza propri cookie e tecnologie nel proprio dominio. PharmaVia non ha controllo su tali cookie.
  Privacy: https://stripe.com/it/privacy

COSA NON UTILIZZIAMO
— Google Analytics — Google Fonts (sostituito con Bunny Fonts EU)
— Facebook Pixel — Cookie di remarketing/retargeting
— Hotjar, Mixpanel, Segment, Amplitude o strumenti simili

GESTIONE PREFERENZE
Per cancellare i dati LocalStorage: usa le impostazioni Privacy del tuo browser.`
  },

  b2bContract: {
    title: "Contratto Farmacia Hub (Template)",
    content: `CONTRATTO DI SERVIZIO PHARMAVIA HUB
Template per farmacie aderenti

PARTI CONTRAENTI

FORNITORE:
Enisa Abazaj — PharmaVia
P.IVA: IT02695860391
Via Giannello 9, 48124 Ravenna (RA)
Email: supporto@pharmavia.it

FARMACIA PARTNER:
Ragione sociale: ___________________________________
P.IVA: ___________________________________
Indirizzo: ___________________________________
Farmacista Titolare / Referente: ___________________________________
Email: ___________________________________

1. OGGETTO

PharmaVia concede accesso alla piattaforma PharmaVia Hub per:
— Dashboard farmacia, gestione licenze pazienti (Hub Patient)
— Ricezione e gestione richieste di refill
— Pubblicazione offerte e comunicazioni nella Bacheca
— Invito e attivazione nuovi pazienti Hub

2. LICENZE PAZIENTI

Numero di licenze: _________
Costo e modalità di pagamento: da concordare separatamente.

3. OBBLIGHI DI PHARMAVIA

— Mantenere la piattaforma operativa (best effort)
— Notificare interruzioni programmate
— Proteggere i dati dei pazienti come da Informativa Privacy
— Fornire supporto tecnico (supporto@pharmavia.it)

4. OBBLIGHI DELLA FARMACIA PARTNER

— Utilizzare la piattaforma solo per le finalità descritte
— Trattare i dati dei pazienti nel rispetto del GDPR e D.Lgs. 196/2003
— Non divulgare né cedere dati dei pazienti a soggetti non autorizzati
— Mantenere riservate le credenziali di accesso
— Segnalare a PharmaVia violazioni dei dati entro 24 ore dalla scoperta
— Comunicare variazioni di P.IVA, sede o titolare entro 30 giorni

5. TRATTAMENTO DEI DATI (GDPR Art. 28 — DPA)

— PharmaVia è Titolare del Trattamento.
— La Farmacia Partner agisce come Responsabile Esterno del Trattamento per i dati dei pazienti Hub collegati, nei limiti strettamente necessari al servizio.
— La Farmacia NON può contattare i pazienti al di fuori di PharmaVia senza consenso esplicito degli stessi.

6. DURATA E RINNOVO

Durata: 12 mesi dalla firma, con rinnovo automatico.
Disdetta: 30 giorni di preavviso a mezzo email.

7. RISOLUZIONE PER INADEMPIMENTO

PharmaVia può risolvere con effetto immediato in caso di violazione degli obblighi di cui agli artt. 4 o 5, o uso illecito della piattaforma.

8. LIMITAZIONE DI RESPONSABILITÀ

PharmaVia non è responsabile per interruzioni causate da manutenzione, guasti dei provider terzi o forza maggiore. Responsabilità massima limitata all'importo versato negli ultimi 12 mesi.

9. LEGGE APPLICABILE E FORO COMPETENTE

Legge italiana. Foro esclusivo: Tribunale di Ravenna.

SOTTOSCRIZIONE

Luogo e data: Ravenna, _____ / _____ / __________

Per PharmaVia — Enisa Abazaj:
_________________________________

Per la Farmacia Partner — [Nome Rappresentante]:
_________________________________  [timbro]

Nota: si raccomanda revisione legale prima della firma.`
  }
};
