import React, { useState } from 'react';
import { Bell, X, CheckCheck } from 'lucide-react';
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
  const dark = settings.isDarkMode;

  const handleLoadMore = async () => {
    setIsLoadingMore(true);
    await fetchNotifications(notificationPage + 1);
    setIsLoadingMore(false);
  };

  const handleClear = async () => {
    await clearNotifications();
    setIsOpen(false);
  };

  const panelBg = dark
    ? 'bg-slate-900 border-emerald-500/15'
    : 'bg-white border-slate-200';

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        onClick={() => setIsOpen(v => !v)}
        className={`p-3 rounded-xl relative transition-colors ${
          dark
            ? 'bg-slate-800 text-slate-400 hover:text-emerald-400'
            : 'bg-slate-100 text-slate-400 hover:text-emerald-600'
        }`}
        aria-label="Notifiche"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-rose-500 text-white text-[8px] font-black flex items-center justify-center rounded-full">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          {/* Full-screen backdrop — closes the panel on tap anywhere */}
          <div
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
            onClick={() => setIsOpen(false)}
          />

          {/* Panel
              Mobile  : fixed, horizontally fills the screen with side margins, below the header
              Desktop : absolute dropdown anchored to the bell button */}
          <div
            className={`
              fixed left-3 right-3 z-50
              md:absolute md:left-auto md:right-0 md:top-auto md:mt-3 md:w-80 md:inset-x-auto
              rounded-2xl border shadow-2xl overflow-hidden
              animate-in slide-in-from-top-2 duration-200
              ${panelBg}
            `}
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}
          >
            {/* Header row */}
            <div className={`flex items-center justify-between px-4 py-3 border-b ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
              <span className={`text-[11px] font-black uppercase tracking-widest ${dark ? 'text-slate-400' : 'text-slate-400'}`}>
                Notifiche {unreadCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px]">{unreadCount}</span>
                )}
              </span>
              <div className="flex items-center space-x-2">
                {notifications.length > 0 && (
                  <button
                    onClick={handleClear}
                    className={`flex items-center space-x-1 text-[10px] font-bold uppercase px-2 py-1 rounded-lg transition-colors ${
                      dark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    <CheckCheck size={12} />
                    <span>Pulisci</span>
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className={`p-1.5 rounded-lg transition-colors ${dark ? 'text-slate-500 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'}`}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Notification list */}
            <div className="max-h-[55vh] overflow-y-auto overscroll-contain">
              {notifications.length === 0 ? (
                <div className="py-14 text-center">
                  <Bell size={28} className="mx-auto mb-3 opacity-10" />
                  <p className={`text-[10px] font-black uppercase tracking-widest opacity-20`}>
                    Nessuna notifica
                  </p>
                </div>
              ) : (
                notifications.map(n => (
                  <div
                    key={n.id}
                    onClick={() => markNotificationAsRead(n.id)}
                    className={`relative px-4 py-3.5 border-b cursor-pointer transition-colors group ${
                      dark ? 'border-slate-800 hover:bg-slate-800/60' : 'border-slate-50 hover:bg-slate-50'
                    } ${!n.read ? (dark ? 'bg-emerald-500/5' : 'bg-emerald-50/60') : ''}`}
                  >
                    {/* Unread dot */}
                    {!n.read && (
                      <div className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    )}
                    <div className="pl-2">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <span className="text-[10px] font-black text-emerald-500 uppercase tracking-tight leading-tight">
                          {n.title}
                        </span>
                        <span className={`text-[9px] font-semibold shrink-0 ${dark ? 'text-slate-600' : 'text-slate-400'}`}>
                          {format(n.timestamp, 'HH:mm')}
                        </span>
                      </div>
                      <p className={`text-xs font-medium leading-snug ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                        {n.message}
                      </p>
                    </div>
                    {/* Delete button — visible on hover */}
                    <button
                      onClick={e => { e.stopPropagation(); deleteNotification(n.id); }}
                      className={`absolute top-3 right-3 p-1 rounded-lg opacity-0 group-hover:opacity-100 transition-all ${
                        dark ? 'text-slate-600 hover:text-rose-400 hover:bg-slate-700' : 'text-slate-300 hover:text-rose-500 hover:bg-rose-50'
                      }`}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))
              )}

              {hasMoreNotifications && (
                <button
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className={`w-full py-3.5 text-[10px] font-black uppercase tracking-wider transition-colors disabled:opacity-40 ${
                    dark ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-emerald-500 hover:bg-emerald-50'
                  }`}
                >
                  {isLoadingMore ? 'Caricamento...' : 'Carica Altre'}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationCenter;
