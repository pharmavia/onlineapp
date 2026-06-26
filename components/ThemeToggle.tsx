import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { usePharmaviaStore } from '../store';

const ThemeToggle: React.FC<{ className?: string }> = ({ className }) => {
  const { settings, toggleTheme } = usePharmaviaStore();
  const isDark = settings.isDarkMode;

  return (
    <button
      onClick={toggleTheme}
      className={`relative inline-flex h-8 w-14 items-center rounded-sm transition-all duration-300 focus:outline-none shadow-inner p-1 ${
        isDark ? 'bg-slate-800 border border-slate-700' : 'bg-slate-200 border border-slate-300'
      } ${className}`}
      aria-label="Toggle Theme"
    >
      <span
        className={`inline-block h-6 w-6 transform rounded-none bg-white shadow-lg transition-transform duration-300 flex items-center justify-center ${
          isDark ? 'translate-x-6 bg-emerald-500' : 'translate-x-0'
        }`}
      />
    </button>
  );
};

export default ThemeToggle;
