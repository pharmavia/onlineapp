
import React from 'react';
import { Home, Calendar, Activity, MapPin, MessageSquare, User, ShieldCheck, Newspaper } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { UserRole } from '../types';
import Tooltip from './Tooltip';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onTouchStart?: React.TouchEventHandler<HTMLElement>;
  onTouchEnd?: React.TouchEventHandler<HTMLElement>;
}

const BottomNav: React.FC<BottomNavProps> = ({ activeTab, setActiveTab, onTouchStart, onTouchEnd }) => {
  const { settings, currentUser } = usePharmaviaStore();
  
  const role = currentUser?.role;

  const patientItems = [
    { id: 'oggi', label: 'Oggi', icon: Home },
    { id: 'terapia', label: 'Terapia', icon: Calendar },
    { id: 'salute', label: 'Salute', icon: Activity },
    { id: 'bacheca', label: 'Bacheca', icon: Newspaper },
    { id: 'profilo', label: 'Profilo', icon: User },
  ];

  const caregiverItems = [
    { id: 'oggi', label: 'Assistenza', icon: ShieldCheck },
    { id: 'bacheca', label: 'Bacheca', icon: Newspaper },
    { id: 'profilo', label: 'Profilo', icon: User },
  ];

  const navItems = role === UserRole.CAREGIVER ? caregiverItems : patientItems;

  const bgColor = settings.isDarkMode ? 'bg-slate-950/80' : 'bg-white/80';
  const borderColor = settings.isDarkMode ? 'border-emerald-500/10' : 'border-slate-200';
  const activeColor = 'text-emerald-500';
  const inactiveColor = settings.isDarkMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 max-w-md mx-auto flex justify-between items-center px-4 pt-3 border-t backdrop-blur-xl ${bgColor} ${borderColor} z-50 rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.1)]`}
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 12px)' }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {navItems.map((item) => (
        <Tooltip key={item.id} text={item.label} position="top">
          <button
            id={`nav-${item.id}`}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center space-y-1.5 flex-1 transition-all relative ${
              activeTab === item.id ? activeColor : inactiveColor
            } active:scale-90`}
          >
            {activeTab === item.id && (
              <div className="absolute -top-4 w-1 h-1 bg-emerald-500 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
            )}
            <item.icon size={20} strokeWidth={activeTab === item.id ? 2.5 : 2} />
            <span className={`text-[9px] font-bold uppercase tracking-widest ${activeTab === item.id ? 'opacity-100' : 'opacity-60'}`}>{item.label}</span>
          </button>
        </Tooltip>
      ))}
    </nav>
  );
};

export default BottomNav;
