import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart3, Users, Landmark, HeartIcon, 
  ArrowRight, ShieldCheck, Activity, Bell, 
  ChevronRight, ChevronLeft, PlayCircle, DatabaseZap,
  Globe, Smartphone, PieChart
} from 'lucide-react';
import { CASE_STUDIES } from '../data/caseStudies';
import { usePharmaviaStore } from '../store';

export const InvestorPortal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [currentCase, setCurrentCase] = useState(0);
  const [view, setView] = useState<'splash' | 'pitch' | 'cases' | 'market'>('splash');
  const seedDemoData = usePharmaviaStore(state => (state as any).seedDemoData);

  const nextCase = () => setCurrentCase((prev) => (prev + 1) % CASE_STUDIES.length);
  const prevCase = () => setCurrentCase((prev) => (prev - 1 + CASE_STUDIES.length) % CASE_STUDIES.length);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.5, staggerChildren: 0.1 } }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1 }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-900 text-white overflow-y-auto selection:bg-brand-primary/30">
      <div className="max-w-6xl mx-auto px-6 py-12 min-h-screen flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center mb-16">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-primary rounded-xl flex items-center justify-center shadow-lg shadow-brand-primary/20">
              <Landmark className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Pharmavia</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400 font-black">Investor Presentation 2026</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-slate-700 text-slate-300 hover:bg-slate-800 transition-all text-xs font-bold uppercase tracking-widest"
          >
            Esci Presentazione
          </button>
        </div>

        {/* Dynamic Content */}
        <AnimatePresence mode="wait">
          {view === 'splash' && (
            <motion.div 
              key="splash"
              initial="hidden" animate="visible" exit="hidden" variants={containerVariants}
              className="flex-1 flex flex-col items-center justify-center text-center py-20"
            >
              <motion.div variants={itemVariants} className="inline-block px-4 py-1.5 rounded-full bg-brand-primary/10 text-brand-primary text-[10px] font-black uppercase tracking-[0.3em] mb-8 border border-brand-primary/20">
                Reshaping Healthcare Adherence
              </motion.div>
              <motion.h2 variants={itemVariants} className="text-5xl md:text-7xl font-black mb-6 tracking-tighter leading-none">
                La Tecnologia al Servizio<br /><span className="text-brand-primary">Della Vita.</span>
              </motion.h2>
              <motion.p variants={itemVariants} className="text-xl text-slate-400 max-w-2xl mb-12 font-medium">
                Pharmavia non è solo un'app, è un ecosistema digitale che connette pazienti, famiglie e farmacie per garantire la massima efficacia terapeutica.
              </motion.p>
              <motion.div variants={itemVariants} className="flex flex-wrap justify-center gap-6">
                <button 
                  onClick={() => setView('cases')}
                  className="px-8 py-4 bg-brand-primary rounded-2xl font-black text-white hover:scale-105 active:scale-95 transition-all shadow-xl shadow-brand-primary/20 flex items-center gap-3 uppercase tracking-tighter"
                >
                  Vedi Casi Studio <ArrowRight className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => setView('market')}
                  className="px-8 py-4 bg-slate-800 rounded-2xl font-black text-slate-300 hover:bg-slate-700 transition-all flex items-center gap-3 uppercase tracking-tighter"
                >
                  Dati di Mercato <PieChart className="w-5 h-5" />
                </button>
              </motion.div>
            </motion.div>
          )}

          {view === 'market' && (
            <motion.div 
              key="market"
              initial="hidden" animate="visible" exit="hidden" variants={containerVariants}
              className="flex-1 py-10"
            >
              <button onClick={() => setView('splash')} className="text-brand-primary font-bold flex items-center gap-2 mb-8 hover:underline">
                <ChevronLeft className="w-4 h-4" /> Torna alla Home
              </button>
              <h2 className="text-4xl font-black mb-12 tracking-tight">Opportunità di Mercato</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {[
                  { icon: <Users />, label: 'Popolazione Over 65 in Italia', value: '14.1M', sub: 'In crescita costante (23.5% del totale)' },
                  { icon: <Landmark />, label: 'Costo Non-Aderenza (EU)', value: '€125B', sub: 'Costi sanitari evitabli ogni anno' },
                  { icon: <Globe />, label: 'Digital Health Market (Global)', value: '$193B', sub: 'CAGR previsto del 15% fino al 2030' }
                ].map((stat, i) => (
                  <motion.div 
                    key={i} variants={itemVariants}
                    className="p-8 bg-slate-800/50 border border-slate-700 rounded-3xl"
                  >
                    <div className="w-12 h-12 bg-slate-700 rounded-xl flex items-center justify-center mb-6 text-brand-primary">
                      {stat.icon}
                    </div>
                    <p className="text-slate-400 text-sm font-bold uppercase tracking-widest mb-2">{stat.label}</p>
                    <h3 className="text-4xl font-black mb-4">{stat.value}</h3>
                    <p className="text-slate-500 text-sm">{stat.sub}</p>
                  </motion.div>
                ))}
              </div>

              <motion.div variants={itemVariants} className="mt-12 p-10 bg-brand-primary/5 border border-brand-primary/20 rounded-3xl">
                <div className="flex flex-col md:flex-row gap-10 items-center">
                  <div className="flex-1">
                    <h3 className="text-2xl font-black mb-4">Perché Pharmavia?</h3>
                    <p className="text-slate-400 leading-relaxed text-lg">
                      Abbiamo identificato una lacuna critica: le app esistenti sono troppo complicate per i pazienti cronici o mancano del collegamento diretto con il caregiver e la farmacia. 
                      <strong> Pharmavia chiude il cerchio.</strong>
                    </p>
                  </div>
                  <div className="w-full md:w-80 h-48 bg-slate-800 rounded-2xl flex items-center justify-center border border-slate-700">
                    <div className="flex items-center gap-4">
                      <div className="flex flex-col items-center">
                        <div className="w-12 h-12 rounded-full bg-emerald-500 flex items-center justify-center mb-2">
                          <Activity className="w-6 h-6 text-white" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 italic">Paziente</span>
                      </div>
                      <div className="w-12 border-t-2 border-dashed border-slate-600" />
                      <div className="flex flex-col items-center">
                        <div className="w-12 h-12 rounded-full bg-brand-primary flex items-center justify-center mb-2">
                          <HeartIcon className="w-6 h-6 text-white" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 italic">Caregiver</span>
                      </div>
                      <div className="w-12 border-t-2 border-dashed border-slate-600" />
                      <div className="flex flex-col items-center">
                        <div className="w-12 h-12 rounded-full bg-amber-500 flex items-center justify-center mb-2">
                          <Landmark className="w-6 h-6 text-white" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 italic">Farmacia</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>

              <div className="mt-12 flex justify-center">
                <button 
                  onClick={() => setView('cases')}
                  className="px-12 py-5 bg-white text-slate-900 rounded-2xl font-black hover:scale-105 active:scale-95 transition-all text-xl"
                >
                  Guarda Come Funziona <ArrowRight className="inline ml-2" />
                </button>
              </div>
            </motion.div>
          )}

          {view === 'cases' && (
            <motion.div 
              key="cases"
              initial="hidden" animate="visible" exit="hidden" variants={containerVariants}
              className="flex-1 py-4"
            >
              <div className="flex justify-between items-end mb-10">
                <div>
                  <button onClick={() => setView('splash')} className="text-brand-primary font-bold flex items-center gap-2 mb-4 hover:underline">
                    <ChevronLeft className="w-4 h-4" /> Torna alla Home
                  </button>
                  <h2 className="text-4xl font-black tracking-tight">Casi Studio Reali</h2>
                </div>
                <div className="flex gap-2">
                  <button onClick={prevCase} className="p-3 bg-slate-800 rounded-xl hover:bg-slate-700 transition-all">
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button onClick={nextCase} className="p-3 bg-slate-800 rounded-xl hover:bg-slate-700 transition-all">
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                {/* Case Details */}
                <div className="md:col-span-7 space-y-8">
                  <motion.div 
                    key={`${CASE_STUDIES[currentCase].id}-detail`}
                    initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
                    className="p-8 bg-slate-800/80 border border-slate-700 rounded-3xl shadow-2xl backdrop-blur-sm"
                  >
                    <div className="flex items-center gap-4 mb-6">
                      <div className="px-3 py-1 rounded-md bg-brand-primary/20 text-brand-primary text-[10px] font-black uppercase tracking-widest">
                        Case Study #{currentCase + 1}
                      </div>
                      <h3 className="text-2xl font-black">{CASE_STUDIES[currentCase].title}</h3>
                    </div>

                    <div className="space-y-6">
                      <div className="flex gap-6">
                        <div className="p-4 bg-slate-700/50 rounded-2xl flex-1 border border-slate-600/50">
                          <p className="text-[10px] font-black text-slate-500 uppercase mb-2">Persona</p>
                          <p className="font-bold text-lg">{CASE_STUDIES[currentCase].persona}</p>
                          <p className="text-sm text-slate-400 mt-1">{CASE_STUDIES[currentCase].condition}</p>
                        </div>
                        <div className="p-4 bg-slate-700/50 rounded-2xl flex-1 border border-slate-600/50">
                          <p className="text-[10px] font-black text-slate-500 uppercase mb-2">Pain Point</p>
                          <p className="text-sm italic text-slate-300 leading-snug">"{CASE_STUDIES[currentCase].painPoint}"</p>
                        </div>
                      </div>

                      <div className="p-6 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
                        <p className="text-[10px] font-black text-emerald-500 uppercase mb-2">La Soluzione Pharmavia</p>
                        <p className="text-slate-300 leading-relaxed font-medium">
                          {CASE_STUDIES[currentCase].solution}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        {CASE_STUDIES[currentCase].metrics.map((m, i) => (
                          <div key={i} className="text-center p-3 bg-slate-900/50 rounded-xl border border-slate-700">
                            <p className="text-2xl font-black text-white">{m.value}</p>
                            <p className="text-[9px] font-bold text-slate-500 uppercase mt-1">{m.label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>

                  <motion.div 
                     variants={itemVariants}
                     className="p-8 bg-brand-primary rounded-3xl flex items-center justify-between shadow-2xl shadow-brand-primary/20 cursor-pointer group"
                     onClick={() => {
                        seedDemoData?.(currentCase);
                        onClose();
                     }}
                  >
                    <div className="flex items-center gap-6 text-white">
                      <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center animate-pulse">
                        <PlayCircle className="w-10 h-10" />
                      </div>
                      <div>
                        <h4 className="text-2xl font-black tracking-tight">Avvia Demo Interattiva</h4>
                        <p className="text-white/70 font-medium tracking-tight">Popola l'app con i dati di questo caso studio</p>
                      </div>
                    </div>
                    <ArrowRight className="w-8 h-8 text-white group-hover:translate-x-2 transition-transform" />
                  </motion.div>
                </div>

                {/* Technical Side Info */}
                <div className="md:col-span-5 space-y-6">
                  <motion.div 
                    initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
                    className="p-8 bg-slate-800/40 border border-slate-700/50 rounded-3xl"
                  >
                    <div className="flex items-center gap-3 mb-6">
                      <DatabaseZap className="text-brand-primary w-5 h-5" />
                      <h4 className="font-bold text-slate-300 uppercase tracking-widest text-xs">Tech Stack Integrato</h4>
                    </div>
                    <div className="space-y-4">
                      {[
                        { label: 'Cloud Persistence', val: 'Supabase Real-time', desc: 'Sincronizzazione istantanea tra Caregiver e Paziente.' },
                        { label: 'AI Engine', val: 'Google Gemini Pro', desc: 'Analisi trend vitali e consigli personalizzati sulla salute.' },
                        { label: 'Security', val: 'AES-256 + OAuth', desc: 'Sicurezza di livello bancario per i dati medici sensibili.' }
                      ].map((t, i) => (
                        <div key={i} className="pb-4 border-b border-slate-700 last:border-0 last:pb-0">
                          <p className="text-sm font-black text-white">{t.val}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{t.desc}</p>
                        </div>
                      ))}
                    </div>
                  </motion.div>

                  <div className="p-8 bg-slate-800/40 border border-slate-700/50 rounded-3xl">
                    <div className="flex items-center gap-3 mb-6">
                      <Activity className="text-brand-primary w-5 h-5" />
                      <h4 className="font-bold text-slate-300 uppercase tracking-widest text-xs">Live Status</h4>
                    </div>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Database Connection</span>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="text-xs font-bold text-emerald-500">Live</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Gemini API Status</span>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="text-xs font-bold text-emerald-500">Active</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Environment</span>
                        <span className="text-xs font-bold text-slate-300">Investor-Sandbox-IT-01</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer */}
        <div className="mt-auto py-10 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center gap-6">
          <p className="text-slate-500 text-xs font-medium">© 2026 Pharmavia Technologies S.r.l. - Confidential Presentation</p>
          <div className="flex gap-8">
            <div className="flex items-center gap-2">
              <Smartphone className="text-slate-500 w-4 h-4" />
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Mobile Native</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="text-slate-500 w-4 h-4" />
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">HIPAA Compliant</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
