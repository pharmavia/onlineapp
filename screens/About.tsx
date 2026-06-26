
import React from 'react';
import { ChevronLeft, Heart, Rocket, Globe, Instagram, Linkedin, ShieldCheck } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { APP_CONFIG } from '../data/appConfig';

interface AboutProps {
  onBack: () => void;
}

const About: React.FC<AboutProps> = ({ onBack }) => {
  const { settings } = usePharmaviaStore();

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
          <h2 className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Su di noi</h2>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest">La nostra missione</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto no-scrollbar space-y-8">
        <div className="text-center space-y-4 py-8">
          <div className="w-24 h-24 bg-emerald-500 text-white rounded-[2.5rem] flex items-center justify-center mx-auto shadow-2xl shadow-emerald-500/20">
            <Heart size={48} fill="currentColor" />
          </div>
          <div className="space-y-1">
            <h3 className={`text-3xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>PharmaVia</h3>
            <p className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.4em]">Versione {APP_CONFIG.version}</p>
          </div>
        </div>

        <div className={`p-8 rounded-3xl border space-y-6 ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-100 shadow-xl'}`}>
          <div className="space-y-4">
            <div className="flex items-center space-x-3 text-emerald-500">
              <Rocket size={20} />
              <h4 className="text-xs font-black uppercase tracking-widest">Il nostro obiettivo</h4>
            </div>
            <p className={`text-sm leading-relaxed ${settings.isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              PharmaVia nasce con l'obiettivo di semplificare la vita di chi deve gestire terapie farmacologiche complesse, fornendo uno strumento intuitivo, sicuro e connesso con il proprio network di assistenza.
            </p>
          </div>

          <div className="h-px w-full bg-slate-100 dark:bg-slate-800" />

          <div className="space-y-4">
            <div className="flex items-center space-x-3 text-emerald-500">
              <ShieldCheck size={20} />
              <h4 className="text-xs font-black uppercase tracking-widest">Sicurezza & Fiducia</h4>
            </div>
            <p className={`text-sm leading-relaxed ${settings.isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              Mettiamo la privacy al primo posto. I tuoi dati sanitari sono protetti da crittografia avanzata e non vengono mai condivisi senza il tuo esplicito consenso.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <a href={APP_CONFIG.website} target="_blank" rel="noopener noreferrer" className={`p-6 rounded-2xl border flex flex-col items-center space-y-2 transition-all ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800 text-slate-400 hover:text-emerald-500' : 'bg-white border-slate-100 text-slate-400 hover:text-emerald-500 shadow-sm'}`}>
            <Globe size={24} />
            <span className="text-[8px] font-black uppercase">Web</span>
          </a>
          <a href={APP_CONFIG.socials.instagram} target="_blank" rel="noopener noreferrer" className={`p-6 rounded-2xl border flex flex-col items-center space-y-2 transition-all ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800 text-slate-400 hover:text-emerald-500' : 'bg-white border-slate-100 text-slate-400 hover:text-emerald-500 shadow-sm'}`}>
            <Instagram size={24} />
            <span className="text-[8px] font-black uppercase">Insta</span>
          </a>
          <a href={APP_CONFIG.socials.linkedin} target="_blank" rel="noopener noreferrer" className={`p-6 rounded-2xl border flex flex-col items-center space-y-2 transition-all ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800 text-slate-400 hover:text-emerald-500' : 'bg-white border-slate-100 text-slate-400 hover:text-emerald-500 shadow-sm'}`}>
            <Linkedin size={24} />
            <span className="text-[8px] font-black uppercase">LinkedIn</span>
          </a>
        </div>

        <div className="text-center space-y-2 pt-4 pb-8">
          <p className={`text-[10px] font-black uppercase tracking-widest opacity-40 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
            © 2026 {APP_CONFIG.companyName}
          </p>
          <p className={`text-[8px] font-bold opacity-20 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
            Made with ❤️ in Italy
          </p>
        </div>
      </div>
    </div>
  );
};

export default About;
