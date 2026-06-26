
import React, { useState } from 'react';
import { Heart, Pill, Activity, Users, ShieldCheck, ChevronRight, ChevronLeft, X, CheckCircle2 } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import Tooltip from '../components/Tooltip';

interface IntroProps {
  onClose: () => void;
}

const Intro: React.FC<IntroProps> = ({ onClose }) => {
  const { settings, updateShowIntro } = usePharmaviaStore();
  const [step, setStep] = useState(0);

  const steps = [
    {
      title: "Benvenuto in PharmaVia",
      description: "La tua salute è il nostro cuore. PharmaVia ti aiuta a gestire le tue terapie in modo semplice, sicuro e condiviso.",
      icon: <Heart size={64} className="text-emerald-500" fill="currentColor" />,
      color: "emerald"
    },
    {
      title: "Gestione Terapie",
      description: "Aggiungi i tuoi farmaci, imposta gli orari e ricevi promemoria puntuali. Non dimenticherai mai più una dose.",
      icon: <Pill size={64} className="text-blue-500" />,
      color: "blue"
    },
    {
      title: "Monitoraggio Salute",
      description: "Registra i tuoi parametri vitali come pressione e glicemia. Visualizza l'andamento nel tempo per un controllo completo.",
      icon: <Activity size={64} className="text-rose-500" />,
      color: "rose"
    },
    {
      title: "Caregiver & Famiglia",
      description: "Collega i tuoi familiari o caregiver. Potranno monitorare la tua aderenza alla terapia e aiutarti in caso di necessità.",
      icon: <Users size={64} className="text-amber-500" />,
      color: "amber"
    },
    {
      title: "Sicurezza & Privacy",
      description: "I tuoi dati sanitari sono protetti da crittografia avanzata nel nostro PharmaVia Data Vault. Solo tu decidi chi può vederli.",
      icon: <ShieldCheck size={64} className="text-indigo-500" />,
      color: "indigo"
    }
  ];

  const handleFinish = async () => {
    await updateShowIntro(false);
    onClose();
  };

  const currentStep = steps[step];

  return (
    <div className={`fixed inset-0 z-[200] flex flex-col transition-colors duration-500 ${settings.isDarkMode ? 'bg-[#041a11]' : 'bg-white'}`}>
      <div className="absolute top-8 right-8 z-10">
        <button 
          onClick={handleFinish}
          className={`p-3 rounded-md transition-all active:scale-95 flex items-center space-x-2 ${
            settings.isDarkMode ? 'text-white/40 hover:text-white bg-white/5' : 'text-slate-400 hover:text-slate-600 bg-slate-100'
          }`}
        >
          <span className="text-xs font-black uppercase tracking-widest">Salta</span>
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-12">
        <div className="animate-in zoom-in duration-500">
          <div className={`p-8 rounded-full bg-opacity-10 mb-4 flex items-center justify-center ${
            currentStep.color === 'emerald' ? 'bg-emerald-500' :
            currentStep.color === 'blue' ? 'bg-blue-500' :
            currentStep.color === 'rose' ? 'bg-rose-500' :
            currentStep.color === 'amber' ? 'bg-amber-500' : 'bg-indigo-500'
          }`}>
            {currentStep.icon}
          </div>
        </div>

        <div className="space-y-4 max-w-sm animate-in fade-in slide-in-from-bottom duration-500" key={step}>
          <h2 className={`text-4xl font-black tracking-tight ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
            {currentStep.title}
          </h2>
          <p className={`text-lg font-medium leading-relaxed ${settings.isDarkMode ? 'text-white/60' : 'text-slate-500'}`}>
            {currentStep.description}
          </p>
        </div>

        <div className="flex space-x-2">
          {steps.map((_, i) => (
            <div 
              key={i} 
              className={`h-2 rounded-full transition-all duration-300 ${
                i === step ? 'w-8 bg-emerald-500' : 'w-2 bg-slate-200 dark:bg-slate-800'
              }`} 
            />
          ))}
        </div>
      </div>

      <div className={`p-8 space-y-6 border-t ${settings.isDarkMode ? 'border-white/5 bg-white/5' : 'border-slate-100 bg-slate-50'}`}>
        <div className="flex space-x-4 w-full">
          {step > 0 && (
            <button 
              onClick={() => setStep(step - 1)}
              className={`flex-1 py-6 rounded-md font-black text-lg flex items-center justify-center space-x-2 active:scale-95 transition-all ${
                settings.isDarkMode ? 'bg-white/5 text-white' : 'bg-white text-slate-900 shadow-sm border border-slate-200'
              }`}
            >
              <ChevronLeft size={24} />
              <span>Indietro</span>
            </button>
          )}
          
          <button 
            onClick={() => step < steps.length - 1 ? setStep(step + 1) : handleFinish()}
            className="flex-[2] py-6 bg-emerald-500 text-white rounded-md font-black text-xl shadow-xl shadow-emerald-500/20 flex items-center justify-center space-x-2 active:scale-95 transition-all"
          >
            <span>{step < steps.length - 1 ? 'Avanti' : 'Fatto'}</span>
            {step < steps.length - 1 ? <ChevronRight size={24} /> : <CheckCircle2 size={24} />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Intro;
