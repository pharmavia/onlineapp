
export const LEGAL_CONTENT = {
  impressum: {
    title: "Impressum / Note Legali",
    // HUMAN_REVIEW_REQUIRED: Verify all legal entity details for Italian compliance
    content: `
      PharmaVia Digital Health S.r.l.
      Sede Legale: Via dell'Innovazione 42, 20126 Milano (MI)
      Capitale Sociale: € 10.000,00 i.v.
      P.IVA e C.F.: 12345678901
      REA: MI - 9876543
      PEC: pharmavia@legalmail.it
      
      Rappresentante Legale: Dott. Mario Rossi
      Contatti: support@pharmavia.it
      
      Responsabile dei contenuti: PharmaVia Digital Health S.r.l.
    `
  },
  privacy: {
    title: "Informativa sulla Privacy",
    // HUMAN_REVIEW_REQUIRED: Must be reviewed by a GDPR expert for health data processing (Art. 9)
    content: `
      La presente Informativa sulla Privacy descrive come PharmaVia raccoglie, utilizza e protegge i tuoi dati personali in conformità con il Regolamento Generale sulla Protezione dei Dati (GDPR).
      
      Ultimo aggiornamento: 15 Marzo 2026
      
      1. Titolare del Trattamento
      Il titolare del trattamento è PharmaVia Digital Health S.r.l., con sede legale in Via dell'Innovazione 42, 20126 Milano (MI), Italia. Email: support@pharmavia.it.
      
      2. Tipologia di Dati Raccolti
      Raccogliamo i seguenti dati:
      - Dati Identificativi: Nome, cognome, indirizzo email.
      - Dati Sanitari: Informazioni sulle terapie farmacologiche, dosaggi, orari di assunzione e parametri vitali (pressione, glicemia, ecc.). Questi dati sono considerati "categorie particolari di dati" ai sensi dell'Art. 9 del GDPR.
      
      3. Architettura di Sicurezza (Data Vault Criptato)
      I tuoi dati sanitari sono protetti da un "Data Vault Criptato":
      - Crittografia AES-256 a riposo sui nostri server.
      - Protocollo TLS 1.3 per ogni trasferimento di dati.
      - Data Residency: Tutti i server sono situati all'interno dell'Unione Europea (Regioni AWS/Supabase di Irlanda e Francoforte).
      - Zero-Knowledge Approach: L'accesso ai tuoi dati particolari è limitato esclusivamente ai soggetti da te autorizzati (Caregiver o Farmacie).

      4. Finalità e Base Giuridica
      Trattiamo i tuoi dati esclusivamente per:
      - Fornire il servizio di promemoria e gestione terapie.
      - Consentire il monitoraggio remoto da parte di caregiver autorizzati.
      - Facilitare la comunicazione sicura con le farmacie aderenti (servizio di Refill digitale), sostituendo canali insicuri come WhatsApp e Email.
      La base giuridica è il tuo consenso esplicito, fornito in fase di registrazione.
      
      5. Conservazione dei Dati
      I dati sono conservati per il tempo strettamente necessario a fornire il servizio o fino alla richiesta di cancellazione da parte dell'utente.
      
      5. Diritti dell'Utente
      Hai il diritto di accedere ai tuoi dati, richiederne la rettifica, la portabilità o la cancellazione definitiva. Puoi esercitare questi diritti tramite le impostazioni dell'app o scrivendo a support@pharmavia.it.
    `
  },
  terms: {
    title: "Termini e Condizioni di Servizio",
    // HUMAN_REVIEW_REQUIRED: Verify medical disclaimers and liability limitations
    content: `
      Benvenuto su PharmaVia. Utilizzando la nostra applicazione, accetti i seguenti Termini e Condizioni.
      
      Ultimo aggiornamento: 15 Marzo 2026
      
      1. Natura del Servizio
      PharmaVia è un'applicazione di supporto alla gestione delle terapie farmacologiche. NON è un dispositivo medico e NON sostituisce in alcun modo il parere, la diagnosi o le prescrizioni del tuo medico curante o di altri professionisti sanitari.
      
      2. Responsabilità dell'Utente
      L'utente è l'unico responsabile della correttezza dei dati inseriti (nomi dei farmaci, dosaggi, orari). PharmaVia non è responsabile per errori derivanti da un inserimento errato delle informazioni.
      
      3. Account e Sicurezza
      Sei responsabile della riservatezza delle tue credenziali di accesso. Ti invitiamo a utilizzare password sicure e a non condividerle con terzi.
      
      4. Limitazione di Responsabilità
      PharmaVia Digital Health S.r.l. non potrà essere ritenuta responsabile per eventuali danni diretti o indiretti derivanti dall'uso o dall'impossibilità di usare l'applicazione, inclusi ritardi o mancate assunzioni di farmaci dovuti a malfunzionamenti tecnici.
      
      5. Modifiche al Servizio
      Ci riserviamo il diritto di aggiornare o modificare l'applicazione e i presenti termini in qualsiasi momento. Le modifiche sostanziali verranno comunicate tramite l'app.
    `
  },
  accountDeletion: {
    title: "Cancellazione Account e Dati",
    content: `
      Puoi richiedere la cancellazione definitiva del tuo account e di tutti i dati associati direttamente dalle impostazioni del profilo.
      Una volta confermata, l'operazione è irreversibile e tutti i dati (terapie, storico salute, collegamenti) verranno eliminati dai nostri server entro 30 giorni, fatti salvi gli obblighi di legge.
    `
  }
};
