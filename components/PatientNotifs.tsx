
import React, { useMemo, useState, useCallback } from 'react';
import { X, Check, ShieldCheck, UserPlus, Info, AlertTriangle, Clock, User, Bell, Loader2 } from 'lucide-react';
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
    notifications, markNotificationAsRead, deleteNotification, clearNotifications
  } = usePharmaviaStore();

  // Per-request loading state — keyed by request ID
  // This replaces the global isInitialDataLoading guard which was blocking all buttons
  // whenever any background fetch was running.
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);

  const handleApprove = useCallback(async (reqId: string) => {
    if (processingId) return; // prevent double-click
    setProcessingId(reqId);
    setErrorId(null);
    try {
      await approveRequest(reqId);
    } catch {
      setErrorId(reqId);
      setTimeout(() => setErrorId(null), 3000);
    } finally {
      setProcessingId(null);
    }
  }, [processingId, approveRequest]);

  const handleReject = useCallback(async (reqId: string) => {
    if (processingId) return;
    setProcessingId(reqId);
    setErrorId(null);
    try {
      await rejectRequest(reqId);
    } catch {
      setErrorId(reqId);
      setTimeout(() => setErrorId(null), 3000);
    } finally {
      setProcessingId(null);
    }
  }, [processingId, rejectRequest]);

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
    <div className="fixed inset-0 z-[250] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300">
      <div className={`w-full max-w-lg ${modalBg} rounded-2xl p-6 shadow-2xl border ${settings.isDarkMode ? 'border-emerald-900/30' : 'border-slate-100'} animate-in slide-in-from-bottom-4 duration-300`}>
        <div className="flex justify-between items-center mb-5">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl">
              <Bell size={22} />
            </div>
            <h2 className={`text-xl font-black tracking-tight ${textColor}`}>Centro Notifiche</h2>
          </div>
          <button onClick={onClose} className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl active:scale-90"><X size={20} /></button>
        </div>

        <div className="space-y-5 max-h-[70vh] overflow-y-auto no-scrollbar pb-2">
          {/* Missed Dose Alerts */}
          {missedDoses.length > 0 && (
            <div className="space-y-3">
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
                   <div key={dose.id} className={`p-4 rounded-xl border flex items-center justify-between group ${settings.isDarkMode ? 'bg-red-500/5 border-red-500/10' : 'bg-red-50 border-red-100'}`}>
                      <div className="flex items-center space-x-3 flex-1">
                         <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0"><Clock size={16} /></div>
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

          {/* Caregiver Requests (Only for patients, only when pending) */}
          {!isCaregiver && requests.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40 px-2 flex items-center space-x-2">
                <UserPlus size={12} className="text-emerald-500" />
                <span>Richieste Caregiver ({requests.length})</span>
              </h3>
              {requests.map((req) => {
                const isProcessing = processingId === req.id;
                const hasError = errorId === req.id;
                return (
                  <div key={req.id} className={`p-4 rounded-xl border ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/20' : 'bg-slate-50 border-slate-200'} space-y-4`}>
                    <div className="flex items-center space-x-3">
                      <div className="w-11 h-11 rounded-xl bg-emerald-500 flex items-center justify-center text-white font-black text-lg">
                        {req.caregiverName.charAt(0)}
                      </div>
                      <div>
                        <h4 className={`font-black text-base ${textColor}`}>{req.caregiverName}</h4>
                        <p className="text-[10px] font-bold uppercase text-emerald-500 opacity-60">Vuole assisterti</p>
                      </div>
                    </div>

                    <div className="p-3 bg-emerald-500/5 rounded-xl border border-emerald-500/10 space-y-2">
                      <p className="text-[10px] font-black uppercase text-emerald-500/40 tracking-widest flex items-center space-x-2">
                        <ShieldCheck size={12} />
                        <span>Permessi Richiesti</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <PermissionTag active={req.permissions?.view} label="Vedi Medicine" />
                        <PermissionTag active={req.permissions?.edit} label="Edita Piano" />
                        <PermissionTag active={req.permissions?.confirm} label="Conferma Dosi" />
                        <PermissionTag active={req.permissions?.manageRefills} label="Gestisci Refill" />
                      </div>
                    </div>

                    {hasError && (
                      <p className="text-[10px] font-black text-red-500 uppercase text-center tracking-wider">
                        Errore. Riprova.
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <button 
                        onClick={() => handleReject(req.id)}
                        disabled={!!processingId}
                        className="py-3.5 rounded-xl bg-red-500/10 text-red-500 font-black text-[10px] uppercase tracking-widest border border-red-500/20 active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                      >
                        {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                        Rifiuta
                      </button>
                      <button 
                        onClick={() => handleApprove(req.id)}
                        disabled={!!processingId}
                        className="py-3.5 rounded-xl bg-emerald-500 text-white font-black text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-500/20 active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                      >
                        {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        Approva
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {totalNotifs === 0 && (
            <div className="py-16 text-center opacity-30 flex flex-col items-center space-y-3">
              <Bell size={40} />
              <p className={`text-base font-black ${textColor}`}>Il tuo vault è aggiornato</p>
            </div>
          )}

          {/* Aggiornamenti Section */}
          {notifications.length > 0 && (
            <div className="space-y-3">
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
                  className={`p-4 rounded-xl border flex items-center justify-between group transition-all relative ${settings.isDarkMode ? 'bg-emerald-500/5 border-emerald-500/10' : 'bg-emerald-50 border-emerald-100'} ${!n.read ? 'ring-1 ring-emerald-500/30' : ''}`}
                >
                  <div 
                    onClick={() => markNotificationAsRead(n.id)}
                    className="flex items-center space-x-3 flex-1 cursor-pointer pr-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                      <ShieldCheck size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`font-black leading-none text-sm ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{n.title}</p>
                      <p className={`text-[10px] font-medium mt-1 leading-normal ${settings.isDarkMode ? 'text-emerald-400/80' : 'text-emerald-600/80'}`}>
                        {n.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    {!n.read && <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification(n.id);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
                      title="Elimina"
                    >
                      <X size={16} />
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
