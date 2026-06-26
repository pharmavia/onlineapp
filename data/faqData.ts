
export interface FAQItem {
  question: string;
  answer: string;
  category: 'general' | 'therapy' | 'caregiver' | 'privacy';
}

export const FAQ_DATA: FAQItem[] = [
  {
    category: 'general',
    question: "Cos'è PharmaVia?",
    answer: "PharmaVia è un assistente digitale completo per la gestione della salute, progettato per aiutare pazienti e caregiver a monitorare terapie, parametri vitali e rimanere in contatto con le farmacie locali."
  },
  {
    category: 'therapy',
    question: "Come aggiungo un nuovo farmaco?",
    answer: "Vai nella sezione 'Terapia' e clicca sul pulsante '+'. Potrai inserire il nome del farmaco, il dosaggio e gli orari di assunzione. L'app ti invierà notifiche automatiche quando è il momento di prenderlo."
  },
  {
    category: 'caregiver',
    question: "Come posso monitorare un mio familiare?",
    answer: "Il tuo familiare deve attivare il 'Caregiver Link' nel suo profilo e fornirti il suo Codice PV univoco. Una volta inserito il codice nel tuo profilo (sezione Caregiver), potrai vedere la sua aderenza alla terapia e ricevere avvisi in caso di dosi saltate."
  },
  {
    category: 'privacy',
    question: "I miei dati sono al sicuro?",
    answer: "Assolutamente sì. PharmaVia utilizza crittografia end-to-end e server sicuri conformi al GDPR. I tuoi dati sanitari sono visibili solo a te e alle persone che autorizzi esplicitamente."
  },
  {
    category: 'therapy',
    question: "Cosa succede se salto una dose?",
    answer: "L'app segnerà la dose come 'Saltata' se non viene confermata entro un certo tempo. Se hai un caregiver collegato, riceverà una notifica per poterti assistere."
  }
];
