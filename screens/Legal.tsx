
import React from 'react';
import { ChevronLeft, Shield, FileText, Scale, Cookie, Building2 } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { LEGAL_CONTENT } from '../data/legalContent';

interface LegalProps {
  onBack: () => void;
  type: 'privacy' | 'terms' | 'impressum' | 'accountDeletion' | 'cookiePolicy' | 'b2bContract';
}

const Legal: React.FC<LegalProps> = ({ onBack, type }) => {
  const { settings } = usePharmaviaStore();
  const content = LEGAL_CONTENT[type];

  const getIcon = () => {
    switch (type) {
      case 'privacy': return <Shield className="text-emerald-500" size={32} />;
      case 'terms': return <Scale className="text-emerald-500" size={32} />;
      case 'impressum': return <FileText className="text-emerald-500" size={32} />;
      case 'accountDeletion': return <Shield className="text-emerald-500" size={32} />;
      case 'cookiePolicy': return <Cookie className="text-emerald-500" size={32} />;
      case 'b2bContract': return <Building2 className="text-emerald-500" size={32} />;
    }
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
          <h2 className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{content.title}</h2>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest">Informazioni Legali</p>
        </div>
      </header>

      <div className={`flex-1 overflow-y-auto p-6 rounded-3xl border ${settings.isDarkMode ? 'bg-slate-900/40 border-slate-800 text-slate-300' : 'bg-white border-slate-100 text-slate-600 shadow-xl'}`}>
        <div className="flex justify-center mb-8">
          <div className={`p-6 rounded-2xl ${settings.isDarkMode ? 'bg-emerald-500/10' : 'bg-emerald-50'}`}>
            {getIcon()}
          </div>
        </div>
        
        <div className="prose prose-sm dark:prose-invert max-w-none">
          {content.content.split('\n').map((line, i) => (
            <p key={i} className="mb-4 leading-relaxed whitespace-pre-wrap">
              {line.trim()}
            </p>
          ))}
        </div>
      </div>
      
      <footer className="mt-8 text-center">
        <p className={`text-[9px] font-bold uppercase tracking-widest opacity-40 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
          Ultimo aggiornamento: {LEGAL_CONTENT.privacy.content.match(/\d+ \w+ \d+/)?.[0]}
        </p>
      </footer>
    </div>
  );
};

export default Legal;
