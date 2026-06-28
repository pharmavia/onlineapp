
export const LEGAL_CONTENT = {
  impressum: {
    title: "Impressum / Note Legali",
    // ⚠️ BEFORE GO-LIVE: Replace all placeholder values below with real company data.
    content: `
      PharmaVia Digital Health S.r.l.
      Sede Legale: [INDIRIZZO REALE DA INSERIRE]
      Capitale Sociale: [CAPITALE DA INSERIRE] i.v.
      P.IVA e C.F.: [PIVA REALE DA INSERIRE]
      REA: [REA DA INSERIRE]
      PEC: [PEC REALE DA INSERIRE]

      Rappresentante Legale: [NOME RAPPRESENTANTE LEGALE]
      Email: support@pharmavia.it
      
      Responsabile dei contenuti: PharmaVia Digital Health S.r.l.

      Iscrizione al Registro delle Imprese: [CAMERA DI COMMERCIO E N. ISCRIZIONE]

      Hosting e infrastruttura: Supabase Inc. (server EU — Irlanda/Francoforte).
      I dati sanitari sono trattati esclusivamente all'interno dell'Unione Europea.
    `
  },
  privacy: {
    title: "Informativa sulla Privacy (Art. 13 GDPR)",
    // ⚠️ BEFORE GO-LIVE: This policy must be reviewed by a GDPR-qualified legal expert,
    // especially regarding health data processing under Art. 9 GDPR and
    // D.Lgs. 196/2003 (Codice Privacy italiano) as amended by D.Lgs. 101/2018.
    // A Data Protection Officer (DPO) appointment may be required under Art. 37 GDPR
    // for systematic processing of health data at large scale.
    content: `
      Informativa sul Trattamento dei Dati Personali ai sensi dell'Art. 13 del Regolamento UE 2016/679 (GDPR) e del D.Lgs. 196/2003.

      Ultimo aggiornamento: 28 Giugno 2026

      1. TITOLARE DEL TRATTAMENTO
      PharmaVia Digital Health S.r.l.
      Email di contatto: support@pharmavia.it
      [⚠️ Inserire indirizzo completo e PEC prima del lancio]

      2. RESPONSABILE DELLA PROTEZIONE DEI DATI (DPO)
      [⚠️ Valutare la nomina di un DPO ai sensi dell'Art. 37 GDPR, obbligatoria in caso di trattamento sistematico su larga scala di dati relativi alla salute. Inserire i contatti del DPO se nominato.]

      3. CATEGORIE DI DATI TRATTATI
      Trattiamo le seguenti categorie di dati personali:
      — Dati identificativi: nome, cognome, indirizzo email, numero di telefono.
      — Dati di salute (categorie particolari ai sensi dell'Art. 9 GDPR): farmaci, dosaggi, orari di assunzione, parametri vitali (pressione arteriosa, glicemia, peso, temperatura).
      — Dati fiscali: codice fiscale (facoltativo, per farmacie partner).
      — Dati di utilizzo: log di accesso e timestamp delle azioni nell'app (anonimizzati).

      4. FINALITÀ E BASE GIURIDICA DEL TRATTAMENTO
      I tuoi dati sono trattati esclusivamente per:
      a) Erogare il servizio di gestione e promemoria terapie farmacologiche.
         Base giuridica: consenso esplicito dell'interessato (Art. 9, par. 2, lett. a GDPR).
      b) Consentire il monitoraggio remoto da parte di caregiver da te autorizzati.
         Base giuridica: consenso esplicito dell'interessato.
      c) Facilitare la comunicazione sicura con le farmacie aderenti alla rete PharmaVia Hub (richieste di refill, offerte).
         Base giuridica: consenso esplicito dell'interessato ed esecuzione del contratto di servizio.
      d) Adempiere agli obblighi di legge applicabili.
         Base giuridica: obbligo legale (Art. 6, par. 1, lett. c GDPR).

      PharmaVia NON vende né cede i tuoi dati a terzi a fini commerciali o pubblicitari.

      5. ARCHITETTURA DI SICUREZZA
      I dati sanitari sono protetti con:
      — Crittografia AES-256 a riposo (at rest) sui server Supabase (UE).
      — Protocollo TLS 1.3 per tutti i trasferimenti di dati (in transit).
      — Row-Level Security (RLS) sul database: ogni utente può accedere esclusivamente ai propri dati.
      — Accesso ai dati sanitari limitato ai soggetti da te esplicitamente autorizzati (caregiver, farmacia di riferimento).
      — Data Residency: tutti i server di elaborazione e archiviazione sono localizzati nell'Unione Europea.

      6. CONSERVAZIONE DEI DATI
      I dati sono conservati per il tempo strettamente necessario a fornire il servizio, e comunque non oltre:
      — 5 anni dall'ultima attività sull'account, per i dati di salute (salvo diverso obbligo di legge).
      — 30 giorni dalla richiesta di cancellazione, per la rimozione tecnica dai backup.
      Puoi richiedere la cancellazione immediata in qualsiasi momento dalle Impostazioni dell'app.

      7. COMUNICAZIONE E CONDIVISIONE DEI DATI
      I tuoi dati sono condivisi solo con:
      — I caregiver che hai esplicitamente autorizzato tramite codice di accoppiamento.
      — La farmacia Hub a cui sei collegato, nei limiti strettamente necessari al servizio.
      — Supabase Inc. (sub-responsabile del trattamento, server UE), per l'hosting dell'infrastruttura.
      Nessun dato è trasferito in paesi extra-UE privi di adeguate garanzie.

      8. DIRITTI DELL'INTERESSATO (Artt. 15-22 GDPR)
      Hai il diritto di:
      — Accesso: ottenere conferma del trattamento e copia dei tuoi dati (Art. 15).
      — Rettifica: correggere dati inesatti (Art. 16).
      — Cancellazione ("diritto all'oblio"): eliminare i tuoi dati (Art. 17) — disponibile nelle Impostazioni.
      — Limitazione: richiedere la sospensione del trattamento (Art. 18).
      — Portabilità: ricevere i tuoi dati in formato strutturato (Art. 20).
      — Opposizione: opporti al trattamento basato su legittimo interesse (Art. 21).
      — Revoca del consenso: in qualsiasi momento, senza pregiudizio per la liceità del trattamento precedente.

      Per esercitare i tuoi diritti, scrivi a support@pharmavia.it oppure usa la sezione "Cancella Account" nelle Impostazioni dell'app.

      Hai inoltre il diritto di proporre reclamo al Garante per la Protezione dei Dati Personali (www.garanteprivacy.it).

      9. AGGIORNAMENTI ALLA PRESENTE INFORMATIVA
      Modifiche sostanziali saranno comunicate tramite notifica in-app con almeno 30 giorni di preavviso.
    `
  },
  terms: {
    title: "Termini e Condizioni di Servizio",
    // ⚠️ BEFORE GO-LIVE: Review medical disclaimers and liability limitations with a legal expert.
    content: `
      Termini e Condizioni di Utilizzo di PharmaVia

      Ultimo aggiornamento: 28 Giugno 2026

      Utilizzando l'applicazione PharmaVia, l'utente accetta integralmente i presenti Termini e Condizioni.

      1. NATURA DEL SERVIZIO
      PharmaVia è un'applicazione di supporto alla gestione delle terapie farmacologiche a uso personale.
      PharmaVia NON è un dispositivo medico ai sensi del Regolamento UE 2017/745 (MDR) e NON sostituisce in alcun modo la valutazione clinica, la diagnosi o le prescrizioni del medico curante, del farmacista o di qualsiasi altro professionista sanitario.
      L'utilizzo dell'app non configura in nessun caso un rapporto medico-paziente.

      2. RESPONSABILITÀ DELL'UTENTE
      L'utente è l'unico responsabile della correttezza e dell'aggiornamento dei dati inseriti (nomi dei farmaci, dosaggi, orari di assunzione). PharmaVia non è in alcun modo responsabile per danni derivanti da inserimento errato, omesso aggiornamento o uso improprio delle informazioni.

      3. ACCOUNT E SICUREZZA
      L'utente è responsabile della riservatezza delle proprie credenziali di accesso. Si raccomanda l'uso di password robuste. In caso di sospetta compromissione dell'account, contattare immediatamente support@pharmavia.it.

      4. SERVIZIO FARMACIA HUB
      La connessione a una Farmacia Hub avviene su richiesta dell'utente e previo consenso esplicito. L'utente può disconnettersi in qualsiasi momento dalle Impostazioni dell'app. I dati condivisi con la farmacia sono limitati a quelli strettamente necessari per il servizio di refill e notifiche.

      5. SERVIZIO CAREGIVER
      L'utente può autorizzare un caregiver alla visualizzazione e/o gestione delle proprie terapie tramite codice di accoppiamento. I permessi concessi al caregiver sono configurabili e revocabili in qualsiasi momento.

      6. LIMITAZIONE DI RESPONSABILITÀ
      PharmaVia Digital Health S.r.l. non potrà essere ritenuta responsabile per danni diretti o indiretti derivanti dall'uso o dall'impossibilità di usare l'applicazione, inclusi — a titolo esemplificativo — ritardi o mancate assunzioni di farmaci dovuti a malfunzionamenti tecnici, interruzioni del servizio o problemi di connettività.
      La responsabilità massima di PharmaVia verso l'utente è limitata all'importo eventualmente pagato per il servizio negli ultimi 12 mesi.

      7. PROPRIETÀ INTELLETTUALE
      Tutti i contenuti, il codice, il design e i marchi dell'applicazione PharmaVia sono di proprietà esclusiva di PharmaVia Digital Health S.r.l. e protetti dalle leggi applicabili sul diritto d'autore e sulla proprietà intellettuale.

      8. LEGGE APPLICABILE E FORO COMPETENTE
      I presenti Termini sono regolati dalla legge italiana. Per qualsiasi controversia sarà competente il Foro del luogo di residenza o domicilio elettivo del consumatore (utente persona fisica), ai sensi del D.Lgs. 206/2005 (Codice del Consumo).

      9. MODIFICHE AI TERMINI
      PharmaVia si riserva il diritto di modificare i presenti Termini con preavviso di almeno 30 giorni tramite notifica in-app. L'utilizzo continuato del servizio dopo tale periodo costituisce accettazione delle modifiche.

      Per informazioni: support@pharmavia.it
    `
  },
  accountDeletion: {
    title: "Cancellazione Account e Portabilità Dati",
    content: `
      Diritto alla Cancellazione (Art. 17 GDPR) e Portabilità (Art. 20 GDPR)

      CANCELLAZIONE ACCOUNT
      Puoi richiedere la cancellazione definitiva del tuo account e di tutti i dati associati direttamente dalle Impostazioni → Profilo → Elimina Account.

      L'operazione è irreversibile. Una volta confermata:
      — Tutti i dati personali (profilo, terapie, dosi, parametri vitali, connessioni) verranno rimossi dai server attivi immediatamente.
      — La rimozione tecnica dai sistemi di backup avverrà entro 30 giorni.
      — I dati già condivisi con caregiver o farmacie hub non potranno essere recuperati una volta eliminati.
      — Eventuali obblighi di conservazione previsti dalla legge (es. registri fiscali) saranno rispettati nella misura strettamente necessaria.

      PORTABILITÀ DEI DATI
      Hai diritto di ricevere i tuoi dati in un formato strutturato e leggibile da macchina (JSON/CSV).
      Per richiedere un export dei tuoi dati, scrivi a support@pharmavia.it indicando il tuo indirizzo email registrato.
      La risposta verrà fornita entro 30 giorni dalla richiesta, come previsto dall'Art. 20 GDPR.

      CONTATTI
      Per qualsiasi richiesta relativa ai tuoi diritti: support@pharmavia.it
      Garante Privacy Italia: www.garanteprivacy.it
    `
  }
};
