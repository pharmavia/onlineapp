
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Activity, CheckCircle2, ArrowLeft, Clock, Flame, 
  Check, ChevronRight, Loader2, Info, AlertTriangle, X, Bell, Pill,
  Plus, Heart, Droplets, Thermometer, UserCheck, ShieldAlert, ShoppingBag, RotateCcw
} from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { UserRole, DoseStatus, VitalType } from '../types';
// Fix: removed missing 'parse' export from date-fns
import { format, differenceInSeconds, differenceInMinutes } from 'date-fns';
import { it } from 'date-fns/locale/it';
import PatientNotifs from '../components/PatientNotifs';
import { GLOSSARY } from '../data/glossary';
import Tooltip from '../components/Tooltip';

interface OggiProps {
  onAddClick: () => void;
  onNavigateToTerapia: () => void;
  onNavigateToSalute?: () => void;
}

const Oggi: React.FC<OggiProps> = ({ onAddClick, onNavigateToTerapia, onNavigateToSalute }) => {
  const { 
    currentUser, activePatientId, setActivePatient, 
    getDosesForDate, updateDoseStatus, fetchInitialData,
    registeredUsers, settings, medications, requests, vitals, doses, connections,
    setActiveVitalType, dismissedDoseAlerts, notifications, setToast, subscribeToPush
  } = usePharmaviaStore();

  const [isListView, setIsListView] = useState(true);
  const toggleView = () => setIsListView(v => !v);

  const lang = settings.language === 'EN' ? 'EN' : 'IT';
  const g = GLOSSARY[lang];

  const [now, setNow] = useState(new Date());
  const [updatingDoseId, setUpdatingDoseId] = useState<string | null>(null);
  const [localTakenIds, setLocalTakenIds] = useState<Set<string>>(new Set());
  const [expandedDoseId, setExpandedDoseId] = useState<string | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);
  // Track whether the user has granted push permission AND a subscription row
  // exists. Initialized from current permission state so the banner doesn't
  // flash on screens where the user already opted in.
  const [pushGranted, setPushGranted] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );

  // Re-hide the banner if the app was put into the background while the user
  // granted permission via the browser's address-bar icon (quiet UI mode).
  // Without this, the banner can stay visible even though permission is granted.
  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      setPushGranted(true);
      // Also re-run subscribeToPush to ensure the DB row exists.
      subscribeToPush().catch(() => {});
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // When a caregiver switches to a different patient, force-refresh data so
  // the adherence and dose statuses reflect the latest DB state immediately.
  useEffect(() => {
    if (isCaregiver && activePatientId) {
      fetchInitialData(true);
    }
  }, [activePatientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'IT' ? 'it-IT' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;
  const targetPatientId = (activePatientId || currentUser?.id) as string;
  const patientProfile = isCaregiver ? registeredUsers.find(u => u.id === targetPatientId) : currentUser;
  const connection = isCaregiver && targetPatientId 
    ? connections.find(c => String(c.caregiverId) === String(currentUser?.id) && String(c.patientId) === String(targetPatientId))
    : null;

  const caregiverPermissions = connection?.permissions;
  const hasViewPermission = !isCaregiver || caregiverPermissions?.view;

  const todayStr = format(now, 'yyyy-MM-dd');
  const todayDoses = useMemo(() => getDosesForDate(todayStr, targetPatientId), [getDosesForDate, todayStr, targetPatientId, doses]);
  
  const missedDosesCount = useMemo(() => {
    const userDismissed = currentUser ? (dismissedDoseAlerts[currentUser.id] || []) : [];
    
    if (!isCaregiver) {
      return todayDoses.filter(d => d.status === DoseStatus.MISSED && !userDismissed.includes(d.id)).length;
    }
    
    const connectedIds = connections
      .filter(c => c.caregiverId === currentUser?.id && c.permissions.view)
      .map(c => c.patientId);
    return doses.filter(d => 
      connectedIds.includes(d.patientId) && 
      d.date === todayStr && 
      !userDismissed.includes(d.id) &&
      // Fix: Replace date-fns parse with native Date for better compatibility
      (d.status === DoseStatus.MISSED || (d.status === DoseStatus.SCHEDULED && differenceInMinutes(now, new Date(`${todayStr}T${d.time}:00`)) >= 5))
    ).length;
  }, [todayDoses, isCaregiver, doses, connections, now, dismissedDoseAlerts]);

  const notificationCount = (isCaregiver ? 0 : requests.length) + missedDosesCount + notifications.filter(n => !n.read).length;

  const takenCount = todayDoses.filter(d => d.status === DoseStatus.TAKEN || localTakenIds.has(d.id)).length;
  const adherence = todayDoses.length > 0 ? Math.round((takenCount / todayDoses.length) * 100) : 100;

  const latestVital = useMemo(() => {
    const patientVitals = vitals.filter(v => v.patientId === targetPatientId).sort((a, b) => b.timestamp - a.timestamp);
    return patientVitals.length > 0 ? patientVitals[0] : null;
  }, [vitals, targetPatientId]);

  const handleTaken = async (did: string) => {
    if (updatingDoseId) return;
    if (isCaregiver && !caregiverPermissions?.confirm) {
       setToast("Non hai il permesso di confermare le dosi", "error");
       return;
    }
    setUpdatingDoseId(did);
    setLocalTakenIds(prev => new Set(prev).add(did));
    
    try {
      await updateDoseStatus(did, DoseStatus.TAKEN, targetPatientId);
    } catch (err: any) {
      setLocalTakenIds(prev => {
        const next = new Set(prev);
        next.delete(did);
        return next;
      });
      if (err?.message === 'INSUFFICIENT_STOCK') {
        setToast('Scorta insufficiente — acquista nuove unità prima di confermare la dose', 'error');
      }
    } finally {
      setUpdatingDoseId(null);
    }
  };

  const openVitalsPage = () => {
    if (latestVital) setActiveVitalType(latestVital.type);
    if (onNavigateToSalute) onNavigateToSalute();
  };

  const nextDose = useMemo(() => {
    const scheduled = todayDoses
      .filter(d => {
        if (d.status !== DoseStatus.SCHEDULED) return false;
        const doseTime = new Date(`${todayStr}T${d.time}:00`);
        // If dose is more than 5 mins in the past, it's effectively missed
        return differenceInMinutes(now, doseTime) < 5;
      })
      .sort((a, b) => a.time.localeCompare(b.time));
    return scheduled.length > 0 ? scheduled[0] : null;
  }, [todayDoses, now, todayStr]);

  const timeUntilNextDose = useMemo(() => {
    if (!nextDose) return null;
    const doseTime = new Date(`${todayStr}T${nextDose.time}:00`);
    const diff = differenceInSeconds(doseTime, now);
    if (diff <= 0) return "Adesso";
    
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    
    return `${h > 0 ? h + 'ore ' : ''}${m}min ${s}sec`;
  }, [nextDose, now, todayStr]);

  const handleUndo = async (did: string) => {
    if (isCaregiver && !caregiverPermissions?.confirm) {
       setToast("Non hai il permesso di annullare le dosi", "error");
       return;
    }
    // Prevent double-undo on the same dose
    if (updatingDoseId === did) return;
    // Remove from the optimistic taken-set FIRST so the UI updates immediately
    // when undoDoseStatus's synchronous optimistic store update fires in the
    // same render batch — no waiting for fetchInitialData to complete.
    setLocalTakenIds(prev => { const next = new Set(prev); next.delete(did); return next; });
    setUpdatingDoseId(did);
    try {
      const { undoDoseStatus } = usePharmaviaStore.getState();
      await undoDoseStatus(did);
    } catch (err) {
      // Roll back the optimistic removal if the undo actually failed
      setLocalTakenIds(prev => new Set(prev).add(did));
      console.error("Undo operation failed");
    } finally {
      setUpdatingDoseId(null);
    }
  };

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-slate-900/40' : 'bg-white';
  const borderColor = settings.isDarkMode ? 'border-emerald-500/10' : 'border-slate-200';

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-md mx-auto px-1 pb-20" onClick={(e) => {
      if (settings.ttsEnabled) {
        const target = e.target as HTMLElement;
        const text = target.innerText || target.getAttribute('aria-label');
        if (text) speak(text);
      }
    }}>
      <header className="flex justify-between items-center">
        <div className="flex items-center space-x-3">
          {isCaregiver && (
            <button onClick={() => setActivePatient(null)} className={`p-3 rounded-md text-emerald-500 active:scale-90 transition-all ${settings.isDarkMode ? 'bg-[#082b1d]' : 'bg-slate-100'}`}>
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            {isCaregiver ? (
              <div className="space-y-1">
                <p className="text-[8px] font-black uppercase text-emerald-500 tracking-[0.3em] opacity-40">{g.monitor}</p>
                <h1 className={`text-2xl font-black tracking-tight ${textColor} leading-none`}>
                  {patientProfile?.name || 'Utente'}
                </h1>
              </div>
            ) : (
              <h1 className={`text-2xl font-black tracking-tight ${textColor} leading-none`}>
                Ciao, {patientProfile?.name?.split(' ')[0] || 'Utente'}
              </h1>
            )}
            {!isCaregiver && (
              <p className="text-[9px] font-black uppercase text-emerald-500 tracking-[0.2em] mt-1 opacity-60">
                {format(now, 'EEEE d MMMM', { locale: it })}
              </p>
            )}
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
           <Tooltip text="Notifiche e Avvisi" position="bottom">
             <button onClick={() => setShowNotifs(true)} className={`relative p-3 rounded-md transition-all ${notificationCount > 0 ? 'bg-amber-500 text-white animate-pulse' : settings.isDarkMode ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-100 text-slate-400'}`}>
                <Bell size={20} />
                {notificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-600 text-white rounded-full text-[10px] flex items-center justify-center font-black border-2 border-[#041a11]">
                     {notificationCount}
                  </span>
                )}
             </button>
           </Tooltip>
           {patientProfile?.streak ? (
             <div className={`px-3 py-1.5 rounded-md flex items-center space-x-2 border shadow-sm ${settings.isDarkMode ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-emerald-50 text-emerald-600 border-emerald-100'}`}>
               <Flame size={14} fill="currentColor" />
               <span className="font-black text-lg">{patientProfile.streak}</span>
             </div>
           ) : null}
        </div>
      </header>

      {/* ── Push notification opt-in banner ─────────────────────────────────────
          Shown only when permission hasn't been granted yet. Uses a button click
          (user gesture) so Chrome allows requestPermission() to show the dialog.
          Hidden for caregivers (they have the PharmacyDashboard toggle instead). */}
      {!isCaregiver && !pushGranted && typeof Notification !== 'undefined' && Notification.permission !== 'denied' && (
        <button
          type="button"
          onClick={async () => {
            const result = await subscribeToPush();
            if (result.saved || Notification.permission === 'granted') {
              setPushGranted(true);
              setToast('Notifiche push attivate ✅', 'success');
            }
          }}
          className={`w-full p-4 rounded-2xl flex items-center space-x-3 border transition-all active:scale-95 ${
            settings.isDarkMode
              ? 'bg-emerald-950/40 border-emerald-500/20 text-emerald-400'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${settings.isDarkMode ? 'bg-emerald-500/20' : 'bg-emerald-100'}`}>
            <Bell size={18} className="text-emerald-500" />
          </div>
          <div className="flex-1 text-left">
            <p className="font-black text-xs uppercase tracking-wider">Abilita Notifiche Push</p>
            <p className={`text-[10px] font-medium mt-0.5 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Ricevi promemoria farmaci anche a schermo spento
            </p>
          </div>
          <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-lg ${settings.isDarkMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600'}`}>
            Attiva
          </span>
        </button>
      )}

      {!hasViewPermission ? (
        <div className={`p-10 rounded-md border ${borderColor} ${cardBg} text-center space-y-6`}>
          <div className="w-20 h-20 bg-red-500/10 text-red-500 rounded-md flex items-center justify-center mx-auto">
            <ShieldAlert size={40} />
          </div>
          <div className="space-y-2">
            <h2 className={`text-xl font-black tracking-tight ${textColor}`}>Accesso Negato</h2>
            <p className="text-xs font-medium opacity-50 leading-relaxed">
              Il paziente ha rimosso i tuoi permessi di visualizzazione. Contatta il paziente per ripristinare l'accesso.
            </p>
          </div>
          <button 
            onClick={() => setActivePatient(null)}
            className="w-full py-4 bg-emerald-500 text-white rounded-md font-black text-xs uppercase tracking-widest shadow-lg active:scale-95 transition-all"
          >
            Torna alla Lista
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4">
            <div className="p-7 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-xl shadow-emerald-500/20 relative overflow-hidden group hover:scale-[1.02] transition-all duration-300">
              <div className="relative z-10 flex justify-between items-end">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-80">{g.adherence_today}</p>
                  <div className="text-6xl font-black leading-none mt-1 tracking-tighter">{adherence}%</div>
                  {timeUntilNextDose && (
                    <div className="mt-4 flex items-center space-x-2 bg-white/20 w-fit px-3 py-1.5 rounded-lg backdrop-blur-md border border-white/20">
                      <Clock size={12} />
                      <span className="text-[10px] font-black uppercase tracking-widest">Prossima: {timeUntilNextDose}</span>
                    </div>
                  )}
                </div>
                {(!isCaregiver || caregiverPermissions?.edit) && (
                  <Tooltip text="Aggiungi Farmaco" position="left">
                    <button onClick={onAddClick} className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-md active:scale-90 transition-all border border-white/20 hover:bg-white/30">
                      <Plus size={24} strokeWidth={3} />
                    </button>
                  </Tooltip>
                )}
              </div>
              <Activity size={120} className="absolute -right-4 -bottom-4 opacity-10 rotate-12 group-hover:rotate-0 transition-transform duration-500" strokeWidth={3} />
            </div>

            {/* Terapia + Vitals tiles — shown for caregivers with view permission */}
            {isCaregiver && caregiverPermissions?.view && (() => {
              const patientMeds = medications.filter(m => m.patientId === targetPatientId && !m.isArchived);
              const lowStockMeds = patientMeds.filter(m => m.totalDoses > 0 && m.remainingDoses <= m.lowStockThreshold);
              return (
                <div className="grid grid-cols-2 gap-3">
                  {/* Terapia tile */}
                  <button
                    onClick={onNavigateToTerapia}
                    className={`p-4 rounded-2xl border ${cardBg} ${borderColor} shadow-lg text-left transition-all active:scale-[0.97] group`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                        <Pill size={18} />
                      </div>
                      <ChevronRight size={14} className="text-emerald-500/30 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <p className="text-[8px] font-black uppercase text-emerald-500 tracking-widest">Terapia</p>
                    <p className={`text-xl font-black tracking-tight leading-none mt-0.5 ${textColor}`}>
                      {patientMeds.length}
                      <span className="text-[9px] uppercase opacity-30 ml-1 font-bold">farm.</span>
                    </p>
                    {lowStockMeds.length > 0 && (
                      <p className="text-[8px] font-black text-amber-500 mt-1">
                        ⚠️ {lowStockMeds.length} scorta bassa
                      </p>
                    )}
                  </button>

                  {/* Vitals tile */}
                  <button
                    onClick={openVitalsPage}
                    className={`p-4 rounded-2xl border ${cardBg} ${borderColor} shadow-lg text-left transition-all active:scale-[0.97] group`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                        {latestVital?.type === VitalType.PRESSURE ? <Heart size={18} /> :
                         latestVital?.type === VitalType.GLUCOSE ? <Droplets size={18} /> :
                         latestVital?.type === VitalType.TEMP ? <Thermometer size={18} /> : <Activity size={18} />}
                      </div>
                      <ChevronRight size={14} className="text-emerald-500/30 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <p className="text-[8px] font-black uppercase text-emerald-500 tracking-widest">{g.latest_analysis}</p>
                    <p className={`text-xl font-black tracking-tight leading-none mt-0.5 ${textColor}`}>
                      {latestVital?.value || '--'}
                      <span className="text-[9px] uppercase opacity-30 ml-1 font-bold">{latestVital?.unit}</span>
                    </p>
                  </button>
                </div>
              );
            })()}
          </div>

          <div className="space-y-4 pb-10">
            <div className="flex items-center justify-between px-2">
              <h3 className={`text-[10px] font-black uppercase tracking-[0.4em] ${textColor} opacity-30`}>{g.timeline_therapy}</h3>
              <div className="flex items-center space-x-3">
                <button 
                  onClick={toggleView}
                  className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-md transition-all ${isListView ? 'bg-emerald-500 text-white' : 'bg-emerald-500/10 text-emerald-500'}`}
                >
                  {isListView ? 'Lista' : 'Card'}
                </button>
                <span className="text-[10px] font-black text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                  {todayDoses.filter(d => d.status === DoseStatus.TAKEN || localTakenIds.has(d.id)).length}/{todayDoses.length} {settings.language === 'IT' ? 'Completate' : 'Completed'}
                </span>
              </div>
            </div>
            <div className={isListView ? "space-y-1" : "space-y-3"}>
              {todayDoses.length > 0 ? todayDoses.map((dose, index) => {
                const isFirst = index === 0;
                const isTaken = dose.status === DoseStatus.TAKEN || localTakenIds.has(dose.id);
                const isMissed = dose.status === DoseStatus.MISSED || (dose.status === DoseStatus.SCHEDULED && differenceInMinutes(now, new Date(`${todayStr}T${dose.time}:00`)) >= 5);
                const isUpdating = updatingDoseId === dose.id;
                const isExpanded = expandedDoseId === dose.id;
                const med = medications.find(m => m.id === dose.medicationId);
                // Stock tracking is active only when totalDoses > 0
                const doseUnits = parseFloat(dose.dosage) || 1;
                const stockTracked = (med?.totalDoses ?? 0) > 0;
                const hasEnoughStock = !stockTracked || (med?.remainingDoses ?? 0) >= doseUnits;
                const isStockLow = stockTracked && hasEnoughStock && (med?.remainingDoses ?? 0) < (med?.lowStockThreshold ?? 5);
                
                const takenByUser = dose.takenBy ? registeredUsers.find(u => u.id === dose.takenBy) : null;
                const takenByName = takenByUser ? takenByUser.name : (dose.takenBy === currentUser?.id ? currentUser?.name : "Utente");

                if (isListView) {
                  return (
                    <div 
                      key={dose.id} 
                      id={isFirst ? "dose-card-0" : undefined}
                      className={`flex flex-col p-3 rounded-xl border ${cardBg} ${isTaken ? 'border-emerald-500/20 opacity-60' : isMissed ? 'border-rose-500/20' : borderColor} transition-all active:scale-[0.99]`}
                      onClick={() => setExpandedDoseId(isExpanded ? null : dose.id)}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center space-x-3 flex-1 min-w-0">
                          <button 
                            onClick={(e) => { e.stopPropagation(); if(!isTaken && hasEnoughStock) handleTaken(dose.id); }}
                            disabled={isTaken || isUpdating || !hasEnoughStock || (isCaregiver && !caregiverPermissions?.confirm)}
                            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-all ${isTaken ? 'bg-emerald-500 text-white' : !hasEnoughStock ? 'bg-red-500/10 text-red-500 cursor-not-allowed' : isMissed ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}
                          >
                            {isUpdating ? <Loader2 size={14} className="animate-spin" /> : isTaken ? <Check size={18} strokeWidth={4} /> : !hasEnoughStock ? <AlertTriangle size={16} /> : isMissed ? <AlertTriangle size={16} /> : <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full" />}
                          </button>
                          <div className="flex-1 min-w-0">
                            <h4 className={`font-bold text-sm leading-tight ${textColor} truncate`}>{dose.medicationName}</h4>
                            <p className="text-[10px] opacity-40 font-medium">{dose.dosage}</p>
                            {stockTracked && (
                              <p className={`text-[9px] font-black mt-0.5 ${!hasEnoughStock ? 'text-red-500' : isStockLow ? 'text-amber-500' : 'text-emerald-500/30'}`}>
                                {!hasEnoughStock ? '✕ Scorta esaurita' : `${med!.remainingDoses} un. rimaste`}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center space-x-3">
                          <div className="text-right flex flex-col items-end">
                            <span className={`text-xs font-black ${isTaken ? 'text-emerald-500' : isMissed ? 'text-rose-500' : 'opacity-40'}`}>{dose.time}</span>
                            {isTaken && <span className="text-[7px] font-black text-emerald-500 uppercase tracking-tighter">Preso</span>}
                            {isMissed && !isTaken && <span className="text-[7px] font-black text-rose-500 uppercase tracking-tighter">Mancato</span>}
                          </div>
                          <ChevronRight size={14} className={`transition-transform ${isExpanded ? 'rotate-90' : ''} opacity-20`} />
                        </div>
                      </div>
                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-emerald-500/5 space-y-3 animate-in slide-in-from-top duration-200">
                          <div className="flex items-center justify-between">
                            <p className="text-[9px] font-black uppercase opacity-30">
                              {isTaken ? `Confermato da: ${takenByName}` : 'In attesa di conferma'}
                            </p>
                            {isTaken && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUndo(dose.id);
                                }}
                                className="flex items-center space-x-2 text-rose-500 text-[10px] font-black uppercase tracking-widest hover:bg-rose-500/10 px-4 py-2 rounded-xl transition-colors border border-rose-500/10"
                              >
                                <RotateCcw size={12} />
                                <span>Annulla</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div 
                    key={dose.id} 
                    id={isFirst ? "dose-card-0" : undefined}
                    className={`p-5 rounded-3xl border transition-all duration-300 hover:scale-[1.01] ${cardBg} ${isTaken ? 'border-emerald-500/20 bg-emerald-500/[0.02]' : isMissed ? 'border-rose-500/20 bg-rose-500/[0.02]' : borderColor} shadow-sm flex flex-col relative overflow-hidden`}
                  >
                    {isTaken && <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />}
                    {isMissed && !isTaken && <div className="absolute top-0 left-0 w-1 h-full bg-rose-500" />}
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-4 flex-1 mr-4 overflow-hidden">
                        <button 
                          onClick={(e) => { e.stopPropagation(); if(!isTaken && hasEnoughStock) handleTaken(dose.id); }}
                          disabled={isTaken || isUpdating || !hasEnoughStock || (isCaregiver && !caregiverPermissions?.confirm)}
                          className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 transition-all duration-300 shadow-sm ${isTaken ? 'bg-emerald-500 text-white shadow-emerald-500/20' : !hasEnoughStock ? 'bg-red-500/10 text-red-500 border border-red-500/20 cursor-not-allowed' : isMissed ? 'bg-rose-500/10 text-rose-500 border border-rose-500/10' : (isCaregiver && !caregiverPermissions?.confirm) ? 'bg-slate-500/10 text-slate-500 border border-slate-500/10 opacity-30' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/10 hover:bg-emerald-500 hover:text-white active:scale-90'}`}
                        >
                          {isUpdating ? <Loader2 size={24} className="animate-spin" /> : isTaken ? <Check size={28} strokeWidth={4} /> : !hasEnoughStock ? <AlertTriangle size={24} strokeWidth={3} /> : isMissed ? <AlertTriangle size={24} strokeWidth={3} /> : <div className="w-3 h-3 bg-emerald-500 rounded-full animate-pulse" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-2">
                            <h4 className={`font-black text-lg leading-tight ${textColor} line-clamp-1 flex-1`}>{dose.medicationName}</h4>
                            <button onClick={() => setExpandedDoseId(isExpanded ? null : dose.id)} className={`p-2 rounded-xl transition-all ${isExpanded ? 'bg-emerald-500/10 text-emerald-500 rotate-180' : 'text-emerald-500/40 hover:text-emerald-500'}`}><Info size={16} /></button>
                          </div>
                          <p className={`text-[11px] font-bold opacity-40 uppercase tracking-tight mt-0.5`}>{dose.dosage}</p>
                          {stockTracked && (
                            <p className={`text-[10px] font-black mt-0.5 ${!hasEnoughStock ? 'text-red-500' : isStockLow ? 'text-amber-500' : 'text-emerald-500/30'}`}>
                              {!hasEnoughStock ? '✕ Scorta esaurita — riordina' : `${med!.remainingDoses} unità rimaste`}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className={`flex flex-col items-end shrink-0`}>
                         <span className={`text-sm font-black ${isTaken ? 'text-emerald-500' : isMissed ? 'text-rose-500' : 'opacity-40'}`}>{dose.time}</span>
                         {isTaken && <span className="text-[8px] font-black text-emerald-500 uppercase tracking-widest mt-1">Preso</span>}
                         {isMissed && !isTaken && <span className="text-[8px] font-black text-rose-500 uppercase tracking-widest mt-1">Mancato</span>}
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-emerald-900/10 animate-in slide-in-from-top duration-300 space-y-4">
                        <div>
                          <p className={`text-[9px] font-black uppercase text-emerald-500 tracking-[0.2em] mb-2`}>{g.special_instructions}</p>
                          <div className={`p-4 rounded-md bg-emerald-500/5 border border-emerald-500/10`}>
                            <p className={`text-[11px] font-medium leading-relaxed italic opacity-70 ${textColor}`}>{med?.instructions || "Nessuna istruzione aggiuntiva."}</p>
                          </div>
                        </div>
                        
                        {isTaken && (
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                               <UserCheck size={14} className="text-emerald-500" />
                               <p className="text-[10px] font-bold text-emerald-500/60 uppercase tracking-widest">Confermato da: {takenByName}</p>
                            </div>
                            {(!isCaregiver || caregiverPermissions?.confirm) && (
                              <button 
                                onClick={() => handleUndo(dose.id)}
                                className="flex items-center space-x-1 px-3 py-1.5 bg-red-500/10 text-red-500 rounded-md text-[9px] font-black uppercase tracking-widest active:scale-95 transition-all"
                              >
                                <X size={12} />
                                <span>Annulla</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }) : (
                <div className="py-20 text-center opacity-20 font-black uppercase tracking-[0.5em] text-[10px]">{g.no_plan_today}</div>
              )}
            </div>
          </div>
        </>
      )}
      {showNotifs && <PatientNotifs onClose={() => setShowNotifs(false)} />}
    </div>
  );
};

export default Oggi;
