import { UserRole, VitalType, DoseStatus } from '../types';

export const CASE_STUDIES = [
  {
    id: 'case-1',
    title: 'Paziente Cronico: L\'Aderenza Terapeutica',
    persona: 'Giuseppe, 78 anni',
    condition: 'Scompenso cardiaco e ipertensione.',
    painPoint: 'Dimentica spesso le medicine pomeridiane e fatica a monitorare la pressione regolarmente.',
    solution: 'Pharmavia invia promemoria acustici e visivi. Giuseppe usa la modalità "Semplificata" con tasti grandi.',
    metrics: [
      { label: 'Aderenza pre-Pharmavia', value: '62%' },
      { label: 'Aderenza post-Pharmavia', value: '94%' },
      { label: 'Visite ER evitate (stimate)', value: '2/anno' }
    ],
    demoData: {
      medications: [
        { name: 'Bisoprololo', dosage: '1.25mg', times: ['08:00'], frequency: 'daily' },
        { name: 'Ramipril', dosage: '5mg', times: ['08:00', '20:00'], frequency: 'daily' },
        { name: 'Lasix', dosage: '25mg', times: ['08:00'], frequency: 'daily' }
      ],
      vitals: [
        { type: VitalType.PRESSURE, value: 135, unit: 'mmHg' },
        { type: VitalType.PRESSURE, value: 128, unit: 'mmHg' }
      ]
    }
  },
  {
    id: 'case-2',
    title: 'Il Caregiver: Monitoraggio Remoto',
    persona: 'Chiara, 45 anni (Figlia)',
    condition: 'Lavora a tempo pieno e vive a 50km dai suoi genitori.',
    painPoint: 'Ansia costante riguardo alla salute dei genitori; non sa se hanno preso le medicine finché non telefona.',
    solution: 'Chiara è collegata tramite il "Cerchio Familiare". Riceve notifiche push se un dosaggio viene saltato o se una pressione è anomala.',
    metrics: [
      { label: 'Riduzione Ansia Caregiver', value: '80%' },
      { label: 'Tempo risparmiato in chiamate di controllo', value: '15 min/giorno' },
      { label: 'Tempo di intervento critico', value: '< 5 min' }
    ],
    demoData: {
      notifications: [
        { title: 'Allerta Dosaggio', message: 'Giuseppe ha mancato la dose di Bisoprololo delle 08:00.' },
        { title: 'Vitali OK', message: 'Tutte le misurazioni di Giuseppe sono nel range oggi.' }
      ]
    }
  },
  {
    id: 'case-3',
    title: 'La Farmacia: Efficienza e HUB Digitale',
    persona: 'Farmacia San Giovanni (HUB Pharmavia)',
    condition: 'Farmacia di quartiere con 3000+ clienti.',
    painPoint: 'Gestione manuale delle ricette, code al banco e scarsa fidelizzazione dei pazienti cronici.',
    solution: 'Gestione automatizzata dei refill. La farmacia invia offerte mirate per integratori (es. Magnesio per chi prende Lasix).',
    metrics: [
      { label: 'Aumento Vendite Cross-selling', value: '+22%' },
      { label: 'Riduzione Code al Banco', value: '-30%' },
      { label: 'Pazienti "Digitalizzati"', value: '450' }
    ],
    demoData: {
      refillRequests: [
        { medication: 'Bisoprololo', status: 'READY' },
        { medication: 'Ramipril', status: 'PENDING' }
      ]
    }
  }
];
