
import React, { useState } from 'react';
import { ChevronLeft, HelpCircle, Mail, MessageSquare, Send, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { FAQ_DATA } from '../data/faqData';
import { APP_CONFIG } from '../data/appConfig';

interface SupportProps {
  onBack: () => void;
}

const Support: React.FC<SupportProps> = ({ onBack }) => {
  const { settings } = usePharmaviaStore();
  const [activeTab, setActiveTab] = useState<'faq' | 'contact' | 'docs'>('faq');
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);
  
  // Form state
  const [formType, setFormType] = useState<'support' | 'feedback' | 'bug'>('support');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !message) return;

    const subject = encodeURIComponent(
      `[PharmaVia ${formType === 'support' ? 'Supporto' : formType === 'feedback' ? 'Feedback' : 'Bug'}] ${email}`
    );
    const body = encodeURIComponent(
      `Da: ${email}\nTipo: ${formType}\n\n${message}`
    );
    window.location.href = `mailto:${APP_CONFIG.supportEmail}?subject=${subject}&body=${body}`;
    setIsSuccess(true);
    setEmail('');
    setMessage('');
  };

  return (
    <div className="flex flex-col h-full animate-in slide-in-from-right duration-300">
      <header className="flex items-center space-x-4 mb-8">
        <button 
          onClick={onBack}
          className={`p-3 rounded-xl transition-colors ${settings.isDarkMode ? 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' : 'bg-white shadow-sm text-slate-600 hover:bg-slate-50'}`}
        >
          <ChevronLeft size={24} />
        </button>
        <div>
          <h2 className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Supporto & FAQ</h2>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest">Siamo qui per aiutarti</p>
        </div>
      </header>

      <div className={`flex p-1 rounded-2xl mb-6 ${settings.isDarkMode ? 'bg-slate-900/60' : 'bg-slate-100'}`}>
        <button 
          onClick={() => setActiveTab('faq')}
          className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'faq' ? 'bg-emerald-500 text-white shadow-lg' : 'text-slate-400'}`}
        >
          FAQ & Funzionalità
        </button>
        <button 
          onClick={() => setActiveTab('contact')}
          className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'contact' ? 'bg-emerald-500 text-white shadow-lg' : 'text-slate-400'}`}
        >
          Contatto
        </button>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {activeTab === 'faq' ? (
          <div className="space-y-4 pb-10">
            <div className="p-4 bg-emerald-500/5 rounded-2xl border border-emerald-500/10 mb-6">
              <p className={`text-xs font-bold leading-relaxed ${settings.isDarkMode ? 'text-emerald-400/60' : 'text-emerald-600/60'}`}>
                In questa sezione trovi le risposte alle domande più frequenti e una spiegazione dettagliata di tutte le funzioni dell'app.
              </p>
            </div>

            {[
      { q: "Cos'è PharmaVia?", a: "PharmaVia è il tuo assistente digitale completo per la salute. È progettato per semplificare la gestione delle terapie farmacologiche, permettendoti di monitorare l'assunzione dei medicinali, registrare i parametri vitali e mantenere un filo diretto con i tuoi familiari (caregiver) e la tua farmacia. L'obiettivo è migliorare l'aderenza terapeutica e garantire la tua sicurezza." },
      { q: "Come funziona la schermata 'Oggi'?", a: "La schermata 'Oggi' è il cuore dell'app. Qui trovi l'elenco cronologico dei farmaci da assumere durante la giornata. Ogni scheda mostra il nome del farmaco, il dosaggio e l'orario previsto. Quando assumi il farmaco, tocca il cerchio a sinistra: diventerà verde con una spunta, confermando l'assunzione. Se dimentichi una dose, l'app ti invierà notifiche di promemoria. In alto trovi anche un riepilogo della tua 'Streak' (continuità), che premia la tua regolarità." },
      { q: "Come posso aggiungere o modificare un farmaco?", a: "Nella sezione 'Terapia', tocca il pulsante (+) in alto a destra per aggiungere un nuovo farmaco. Inserisci il nome, il dosaggio (es. 1 compressa), la frequenza (giornaliera, settimanale o personalizzata) e gli orari. Puoi anche inserire la quantità totale di pillole nella confezione: PharmaVia terrà il conto per te e ti avviserà quando le scorte stanno per finire, permettendoti di richiedere un refill alla farmacia con un semplice tocco." },
      { q: "Cosa sono i 'Parametri Vitali' e come si usano?", a: "Nella sezione 'Salute', puoi monitorare parametri come Pressione Arteriosa, Glicemia, Peso e Temperatura. Tocca '+ Registra' per inserire un nuovo valore. L'app organizza questi dati in grafici interattivi che mostrano l'andamento nel tempo. Questo è estremamente utile da mostrare al tuo medico durante le visite per fornire un quadro clinico preciso e aggiornato." },
      { q: "Come funziona il collegamento con un Caregiver?", a: "Un Caregiver è una persona di fiducia che può aiutarti a gestire la tua salute. Nel tuo 'Profilo', troverai un 'Codice Paziente' univoco (es. PV-123456). Condividi questo codice con il tuo caregiver. Una volta che lui lo avrà inserito nella sua app, sarete collegati. Il caregiver potrà vedere in tempo reale se hai assunto i farmaci, ricevere avvisi in caso di dosi saltate e aiutarti a gestire il calendario delle medicine." },
      { q: "I miei dati sono protetti?", a: "La tua privacy è la nostra priorità. Utilizziamo il sistema 'Data Vault', che applica protocolli di crittografia di livello bancario a tutti i tuoi dati sanitari. Le informazioni sono memorizzate in modo sicuro e sono accessibili solo a te e alle persone che hai esplicitamente autorizzato (come il tuo caregiver). Nessun dato viene condiviso con terze parti senza il tuo consenso." },
      { q: "Cosa succede se salto una dose?", a: "Se l'orario di assunzione passa senza che tu abbia confermato la dose, l'app invierà una serie di notifiche di promemoria. Se dopo un certo periodo la dose risulta ancora mancata, e hai un caregiver collegato, anche lui riceverà una notifica. Questo sistema di sicurezza 'a cascata' garantisce che qualcuno possa intervenire se necessario." },
      { q: "Come posso cambiare la password o i dati del profilo?", a: "Vai nella sezione 'Profilo'. Qui puoi toccare la tua foto per cambiarla, o accedere a 'Sicurezza' per modificare la tua password. Puoi anche regolare impostazioni di accessibilità come il 'Testo Grande' o la 'Sintesi Vocale' (TTS), che legge ad alta voce i nomi dei farmaci e le istruzioni per aiutarti se hai difficoltà visive." },
      { q: "L'app funziona se non ho connessione internet?", a: "Sì, PharmaVia è progettata per funzionare anche offline. I promemoria locali e la possibilità di segnare le dosi come assunte rimangono attivi. Non appena il tuo dispositivo si ricollegherà a internet, l'app sincronizzerà automaticamente tutti i dati con il server, aggiornando anche il tuo caregiver." },
      { q: "Cos'è la 'Bacheca'?", a: "La 'Bacheca' è il tuo centro informazioni. Qui trovi consigli sulla salute, notizie utili e offerte speciali dalla tua farmacia di fiducia. Se sei collegato a un 'Hub' (una farmacia specifica), potrai ricevere coupon e promozioni riservate direttamente in questa sezione." },
      { q: "Come posso richiedere assistenza?", a: "Se riscontri problemi tecnici o hai domande specifiche, usa la scheda 'Contatto' in questa sezione. Puoi inviarci un messaggio descrivendo il problema e il nostro team di supporto ti risponderà il prima possibile tramite email." },
      { q: "Cos'è il sistema 'Streak'?", a: "Il sistema 'Streak' premia la tua costanza. Ogni giorno in cui assumi tutti i tuoi farmaci come prescritto, il tuo contatore aumenta di uno. Mantenere una streak alta è un segno di eccellente aderenza alla terapia, che è fondamentale per l'efficacia delle cure." },
      { q: "Posso esportare i miei dati?", a: "Sì! In due modi. Dal menu Salute puoi generare un Report PDF completo in stile documento clinico, con terapia farmacologica, aderenza degli ultimi 30 giorni e storico dei parametri vitali con valori di riferimento — perfetto da portare dal medico. Dal Profilo → Esporta i miei dati puoi invece scaricare un file JSON (GDPR Art. 20) con tutti i tuoi dati grezzi." },
      { q: "Come gestisco le scorte di farmaci?", a: "Quando aggiungi un farmaco in 'Terapia', inserisci il numero di dosi disponibili (es. 30 compresse). Ogni volta che segni una dose come 'Presa', l'app scala una dose. Quando arrivi a una soglia critica (es. 5 dosi rimaste), riceverai un avviso per ricordarti di procurarti una nuova confezione." }
            ].map((faq, index) => (
              <div 
                key={index}
                className={`rounded-2xl border transition-all ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}
              >
                <button 
                  onClick={() => setExpandedFaq(expandedFaq === index ? null : index)}
                  className="w-full p-5 flex items-center justify-between text-left"
                >
                  <span className={`text-sm font-black pr-4 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{faq.q}</span>
                  {expandedFaq === index ? <ChevronUp size={18} className="text-emerald-500 shrink-0" /> : <ChevronDown size={18} className="text-slate-400 shrink-0" />}
                </button>
                {expandedFaq === index && (
                  <div className={`px-5 pb-5 text-xs font-medium leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    <div className="h-px w-full bg-slate-100 dark:bg-slate-800 mb-4" />
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
            
            <div className={`p-6 rounded-3xl border-2 border-dashed text-center space-y-3 mt-8 ${settings.isDarkMode ? 'border-emerald-500/10 bg-emerald-500/5' : 'border-slate-200 bg-slate-50'}`}>
              <HelpCircle size={32} className="mx-auto text-emerald-500/30" />
              <p className={`text-xs font-bold ${settings.isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>Hai ancora dubbi?</p>
              <button 
                onClick={() => setActiveTab('contact')}
                className="text-[10px] font-black uppercase text-emerald-500 tracking-widest hover:underline"
              >
                Contattaci per assistenza
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className={`p-8 rounded-3xl border ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-100 shadow-xl'}`}>
              {isSuccess ? (
                <div className="py-12 text-center space-y-6 animate-in zoom-in duration-300">
                  <div className="w-20 h-20 bg-emerald-500 text-white rounded-3xl flex items-center justify-center mx-auto shadow-2xl shadow-emerald-500/20">
                    <CheckCircle2 size={40} strokeWidth={3} />
                  </div>
                  <div className="space-y-2">
                    <h3 className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Client Email Aperto!</h3>
                    <p className={`text-[10px] font-bold leading-relaxed px-4 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      Il tuo client email si è aperto con il messaggio pre-compilato. Invia l'email per contattarci. Risponderemo entro 2 giorni lavorativi a supporto@pharmavia.it.
                    </p>
                  </div>
                  <button 
                    onClick={() => setIsSuccess(false)}
                    className="px-8 py-4 bg-emerald-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg active:scale-95 transition-all"
                  >
                    Invia un altro messaggio
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">

                  <div className="space-y-4">
                    <label className={`text-[10px] font-black uppercase tracking-widest opacity-40 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Tipo di richiesta</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'support', label: 'Supporto', icon: HelpCircle },
                        { id: 'feedback', label: 'Feedback', icon: MessageSquare },
                        { id: 'bug', label: 'Bug', icon: Mail }
                      ].map((type) => (
                        <button
                          key={type.id}
                          type="button"
                          onClick={() => setFormType(type.id as any)}
                          className={`py-3 rounded-xl border flex flex-col items-center space-y-2 transition-all ${formType === type.id ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg' : settings.isDarkMode ? 'bg-slate-800/50 border-slate-700 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'}`}
                        >
                          <type.icon size={18} />
                          <span className="text-[8px] font-black uppercase">{type.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className={`text-[10px] font-black uppercase tracking-widest opacity-40 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>La tua Email</label>
                    <input 
                      type="email" 
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@esempio.it"
                      className={`w-full p-5 rounded-2xl border-2 font-bold outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-600' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-300'}`}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className={`text-[10px] font-black uppercase tracking-widest opacity-40 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Messaggio</label>
                    <textarea 
                      required
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Come possiamo aiutarti?"
                      className={`w-full p-5 rounded-2xl border-2 font-bold outline-none focus:border-emerald-500 transition-all resize-none ${settings.isDarkMode ? 'bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-600' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-300'}`}
                    />
                  </div>

                  <button 
                    type="submit"
                    disabled={isSubmitting || !email || !message}
                    className="w-full py-6 bg-emerald-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center space-x-3 active:scale-95 disabled:opacity-30 transition-all"
                  >
                    {isSubmitting ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Send size={18} />
                        <span>Invia Richiesta</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>

            <div className={`p-6 rounded-3xl border text-center space-y-4 ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50 border-slate-100'}`}>
              <div className="flex items-center justify-center space-x-3 text-emerald-500">
                <Mail size={20} />
                <h4 className="text-[10px] font-black uppercase tracking-widest">Contatto Diretto</h4>
              </div>
              <p className={`text-xs font-bold leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Per assistenza urgente o richieste legali, scrivi a:
              </p>
              <a 
                href={`mailto:${APP_CONFIG.supportEmail}`}
                className="block p-4 rounded-xl bg-emerald-500/10 text-emerald-500 font-black text-xs tracking-wider border border-emerald-500/20 hover:bg-emerald-500/20 transition-all"
              >
                {APP_CONFIG.supportEmail}
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Support;
