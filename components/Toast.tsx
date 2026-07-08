
import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { usePharmaviaStore } from '../store';

const Toast: React.FC = () => {
  const { toast, hideToast, settings } = usePharmaviaStore();

  if (!toast || !toast.visible) return null;

  const icons = {
    success: <CheckCircle2 className="text-emerald-500" size={20} />,
    error: <AlertCircle className="text-rose-500" size={20} />,
    info: <Info className="text-blue-500" size={20} />,
  };

  const bgColors = {
    success: settings.isDarkMode ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-emerald-50 border-emerald-100',
    error: settings.isDarkMode ? 'bg-rose-500/10 border-rose-500/20' : 'bg-rose-50 border-rose-100',
    info: settings.isDarkMode ? 'bg-blue-500/10 border-blue-500/20' : 'bg-blue-50 border-blue-100',
  };

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[300] w-full max-w-xs animate-in slide-in-from-top duration-300 px-4"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
    >
      <div className={`flex items-center p-4 rounded-2xl border shadow-xl backdrop-blur-md ${bgColors[toast.type]}`}>
        <div className="shrink-0">{icons[toast.type]}</div>
        <div className="ml-3 flex-1">
          <p className={`text-xs font-black uppercase tracking-widest ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
            {toast.message}
          </p>
        </div>
        <button 
          onClick={hideToast}
          className="ml-4 p-1 rounded-lg hover:bg-black/5 transition-colors"
        >
          <X size={16} className="opacity-40" />
        </button>
      </div>
    </div>
  );
};

export default Toast;
