
import React, { useState } from 'react';
import { Bell, X } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { format } from 'date-fns';

const NotificationCenter: React.FC = () => {
  const { 
    notifications, markNotificationAsRead, deleteNotification, 
    clearNotifications, settings, fetchNotifications, 
    notificationPage, hasMoreNotifications 
  } = usePharmaviaStore();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  
  const unreadCount = notifications.filter(n => !n.read).length;

  const handleLoadMore = async () => {
    setIsLoadingMore(true);
    await fetchNotifications(notificationPage + 1);
    setIsLoadingMore(false);
  };

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className={`p-3 transition-colors rounded-xl relative ${settings.isDarkMode ? 'bg-slate-800 text-slate-400 hover:text-emerald-500' : 'bg-slate-50 text-slate-400 hover:text-emerald-500'}`}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-2 right-2 w-4 h-4 bg-rose-500 text-white text-[8px] font-black flex items-center justify-center rounded-full border-2 border-white dark:border-slate-800">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className={`absolute right-0 mt-3 w-80 rounded-2xl shadow-2xl border overflow-hidden z-50 animate-in slide-in-from-top-2 duration-200 ${settings.isDarkMode ? 'bg-slate-900 border-emerald-500/20' : 'bg-white border-slate-100'}`}>
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <h3 className="text-xs font-black uppercase tracking-widest opacity-40">Notifiche</h3>
            <div className="flex items-center space-x-3">
              <button onClick={clearNotifications} className="text-[10px] font-bold text-emerald-500 uppercase hover:underline">Pulisci</button>
              <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>
            </div>
          </div>
          <div className="max-h-[400px] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-10 text-center opacity-20 font-bold text-[10px] uppercase tracking-widest">Nessuna notifica</div>
            ) : (
              notifications.map(n => (
                <div 
                  key={n.id} 
                  className={`p-4 border-b border-slate-50 dark:border-slate-800 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 group relative ${!n.read ? 'bg-emerald-500/5' : ''}`}
                >
                  <div 
                    onClick={() => markNotificationAsRead(n.id)}
                    className="flex-1"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-[10px] font-black text-emerald-500 uppercase tracking-tight">{n.title}</span>
                      <span className="text-[8px] font-bold text-slate-400">{format(n.timestamp, 'HH:mm')}</span>
                    </div>
                    <p className="text-xs font-bold leading-relaxed">{n.message}</p>
                  </div>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotification(n.id);
                    }}
                    className="absolute top-4 right-4 p-1 text-slate-400 hover:text-rose-500 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))
            )}
            {hasMoreNotifications && (
              <button 
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="w-full py-3 text-[10px] font-black uppercase text-emerald-500 hover:bg-emerald-500/5 transition-colors disabled:opacity-50"
              >
                {isLoadingMore ? 'Caricamento...' : 'Carica Altre'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationCenter;
