
import React, { useMemo } from 'react';
import { X, Check, ShieldCheck, UserPlus, Info, AlertTriangle, Clock, User, Bell } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { UserRole, DoseStatus } from '../types';
// Fix: removed missing 'parse' export from date-fns
import { format, differenceInMinutes } from 'date-fns';

interface PatientNotifsProps {
  onClose: () => void;
}

const PatientNotifs: React.FC<PatientNotifsProps> = ({ onClose }) => {
  const { 
    requests, approveRequest, rejectRequest, settings, 
    doses, currentUser, connections, dismissedDoseAlerts, dismissDoseAlert,
    isInitialDataLoading, notifications, markNotificationAsRead, deleteNotification, clearNotifications
  } = usePharmaviaStore();

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const modalBg = settings.isDarkMode ? 'bg-[#041a11]' : 'bg-white';
  
  const now = new Date();
  const todayStr = format(now, 'yyyy-MM-dd');
  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;

  // For caregivers: find missed doses across all assisted patients
  const missedDoses = useMemo(() => {
    const userDismissed = currentUser ? (dismissedDoseAlerts[currentUser.id] || []) : [];
    
    const filterMissed = (d: any) => {
      const isDismissed = userDismissed.includes(d.id);
      if (isDismissed) return false;
      
      const doseTime = new Date(`${todayStr}T${d.time}:00`);
      return d.date === todayStr && (
        d.status === DoseStatus.MISSED || 
        (d.status === DoseStatus.SCHEDULED && differenceInMinutes(now, doseTime) >= 5)
      );
    };

    if (!isCaregiver) {
      return doses.filter(d => d.patientId === currentUser?.id && filterMissed(d));
    }
    
    const connectedIds = connections.filter(c => c.caregiverId === currentUser?.id).map(c => c.patientId);
    return doses.filter(d => connectedIds.includes(d.patientId) && filterMissed(d));
  }, [doses, currentUser, connections, isCaregiver, now, todayStr, dismissedDoseAlerts]);

  const totalNotifs = (isCaregiver ? 0 : requests.length) + missedDoses.length + notifications.length;

  return (
    <div className="fixed inset-0 z-[250] bg-black/95 backdrop-blur-xl flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-300">
      <div className={`w-full max-w-lg ${modalBg} rounded-md p-8 shadow-2xl border-2 ${settings.isDarkMode ? 'border-emerald-900/30' : 'border-slate-100'} animate-in slide-in-from-bottom duration-400`}>
        <div className="flex justify-between items-center mb-10">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-emerald-500/10 text-emerald-500 rounded-md">
              <Bell size={24} />
            </div>
            <h2 className={`text-2xl font-black tracking-tight ${textColor}`}>Centro Notifiche</h2>
          </div>
          <button onClick={onClose} className="p-3 bg-emerald-500/10 text-emerald-500 rounded-md active:scale-90"><X size={24} /></button>
        </div>

        <div className="space-y-8 max-h-[65vh] overflow-y-auto no-scrollbar pb-10">
          {/* Missed Dose Alerts */}
          {missedDoses.length > 0 && (
            <div className="space-y-4">
               <h3 className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40 px-2 flex items-center justify-between">
                 <div className="flex items-center space-x-2">
                    <AlertTriangle size={12} className="text-red-500" />
                    <span>Avvisi Terapia</span>
                 </div>
                 {missedDoses.length > 1 && (
                    <button onClick={() => missedDoses.forEach(d => dismissDoseAlert(d.id))} className="text-[8px] hover:text-red-500 transition-colors">Svuota Tutti</button>
                 )}
               </h3>
               {missedDoses.map(dose => {
                 const patient = isCaregiver ? connections.find(c => c.patientId === dose.patientId) : null;
                 return (
                   <div key={dose.id} className={`p-5 rounded-md border flex items-center justify-between group ${settings.isDarkMode ? 'bg-red-500/5 border-red-500/10' : 'bg-red-50 border-red-100'}`}>
                      <div className="flex items-center space-x-4 flex-1">
                         <div className="w-10 h-10 rounded-md bg-red-500/10 text-red-500 flex items-center justify-center shrink-0"><Clock size={18} /></div>
                         <div className="min-w-0 flex-1">
                            <p className={`font-black leading-none text-sm truncate ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{dose.medicationName}</p>
                            <p className="text-[10px] font-medium text-red-500/80 mt-1">
                               {isCaregiver ? `${patient?.patientName} - ` : ''}Dose Saltata {dose.time}
                            </p>
                         </div>
                      </div>
                      <button 
                        onClick={() => dismissDoseAlert(dose.id)}
                        className="p-3 text-red-500/40 hover:text-red-500 transition-all ml-2"
                      >
                         <X size={16} strokeWidth={3} />
                      </button>
                   </div>
                 );
               })}
            </div>
          )}

          {/* Caregiver Requests (Only for patients) */}
          {!isCaregiver && (
            <div className="space-y-4">
              <h3 className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40 px-2 flex items-center space-x-2">
                <UserPlus size={12} className="text-emerald-500" />
                <span>Richieste Caregiver</span>
              </h3>
              {requests.map((req) => (
                <div key={req.id} className={`p-6 rounded-md border ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/20' : 'bg-slate-50 border-slate-200'} space-y-6`}>
                  <div className="flex items-center space-x-4">
                    <div className="w-14 h-14 rounded-md bg-emerald-500 flex items-center justify-center text-white font-black text-xl">
                      {req.caregiverName.charAt(0)}
                    </div>
                    <div>
                      <h4 className={`font-black text-lg ${textColor}`}>{req.caregiverName}</h4>
                      <p className="text-[10px] font-bold uppercase text-emerald-500 opacity-60">Vuole assisterti</p>
                    </div>
                  </div>

                  <div className="p-4 bg-emerald-500/5 rounded-md border border-emerald-500/10 space-y-3">
                    <p className="text-[10px] font-black uppercase text-emerald-500/40 tracking-widest flex items-center space-x-2">
                      <ShieldCheck size={14} />
                      <span>Permessi Richiesti</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <PermissionTag active={req.permissions.view} label="Vedi Medicine" />
                      <PermissionTag active={req.permissions.edit} label="Edita Piano" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <button 
                      onClick={() => rejectRequest(req.id)}
                      disabled={isInitialDataLoading}
                      className="py-4 rounded-md bg-red-500/10 text-red-500 font-black text-[10px] uppercase tracking-widest border border-red-500/20 active:scale-95 transition-all disabled:opacity-30"
                    >
                      Rifiuta
                    </button>
                    <button 
                      onClick={() => approveRequest(req.id)}
                      disabled={isInitialDataLoading}
                      className="py-4 rounded-md bg-emerald-500 text-white font-black text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-500/20 active:scale-95 transition-all disabled:opacity-30"
                    >
                      Approva
                    </button>
                  </div>
                </div>
              ))}
              {requests.length === 0 && !missedDoses.length && notifications.length === 0 && (
                <p className="text-[10px] font-bold opacity-20 uppercase tracking-widest text-center py-4">Nessuna richiesta pendente</p>
              )}
            </div>
          )}

          {totalNotifs === 0 && (
            <div className="py-20 text-center opacity-30 flex flex-col items-center space-y-4">
              <Bell size={48} />
              <p className={`text-lg font-black ${textColor}`}>Il tuo vault è aggiornato</p>
            </div>
          )}

          {/* Aggiornamenti Section */}
          {notifications.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40 flex items-center space-x-2">
                  <Bell size={12} className="text-emerald-500" />
                  <span>Aggiornamenti</span>
                </h3>
                <button 
                  onClick={clearNotifications}
                  className="text-[8px] font-black uppercase tracking-widest text-emerald-500 hover:text-rose-500 transition-colors"
                >
                  Svuota Tutto
                </button>
              </div>
              {notifications.map(n => (
                <div 
                  key={n.id} 
                  className={`p-5 rounded-md border flex items-center justify-between group transition-all relative ${settings.isDarkMode ? 'bg-emerald-500/5 border-emerald-500/10' : 'bg-emerald-50 border-emerald-100'} ${!n.read ? 'ring-1 ring-emerald-500/30' : ''}`}
                >
                  <div 
                    onClick={() => markNotificationAsRead(n.id)}
                    className="flex items-center space-x-4 flex-1 cursor-pointer pr-4"
                  >
                    <div className="w-10 h-10 rounded-md bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                      <ShieldCheck size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`font-black leading-none text-sm ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{n.title}</p>
                      <p className={`text-[10px] font-medium mt-1 leading-normal ${settings.isDarkMode ? 'text-emerald-400/80' : 'text-emerald-600/80'}`}>
                        {n.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    {!n.read && <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification(n.id);
                      }}
                      className="p-2 text-slate-400 hover:text-rose-500 transition-colors"
                      title="Elimina"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const PermissionTag = ({ active, label }: { active: boolean, label: string }) => (
  <span className={`px-3 py-1.5 rounded-full text-[8px] font-black uppercase ${active ? 'bg-emerald-500/20 text-emerald-500' : 'bg-slate-500/10 text-slate-500 opacity-40'}`}>
    {label}
  </span>
);

export default PatientNotifs;
