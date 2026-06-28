
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { usePharmaviaStore } from './store';
import Onboarding from './screens/Onboarding';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserRole, DoseStatus } from './types';
import { Loader2, Heart, Sparkles, Lock, Check, Bell, X, ShieldAlert } from 'lucide-react';
import { format, differenceInMinutes } from 'date-fns';

// Lazy load screens for performance
const Oggi = lazy(() => import('./screens/Oggi'));
const Terapia = lazy(() => import('./screens/Terapia'));
const Salute = lazy(() => import('./screens/Salute'));
const Farmacie = lazy(() => import('./screens/Farmacie'));
const Bacheca = lazy(() => import('./screens/Bacheca'));
const Profile = lazy(() => import('./screens/Profile'));
const AdminDashboard = lazy(() => import('./screens/AdminDashboard'));
const PharmacyDashboard = lazy(() => import('./screens/PharmacyDashboard'));
const AddMedication = lazy(() => import('./screens/AddMedication'));
const CaregiverTab = lazy(() => import('./screens/CaregiverTab'));
const Support = lazy(() => import('./screens/Support'));
const Legal = lazy(() => import('./screens/Legal'));
const About = lazy(() => import('./screens/About'));
const BottomNav = lazy(() => import('./components/BottomNav'));
const Intro = lazy(() => import('./screens/Intro'));
import Toast from './components/Toast';

const ScreenSkeleton = () => (
  <div className="animate-pulse space-y-6 p-4">
    <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-3xl w-full" />
    <div className="space-y-3">
      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4" />
      <div className="h-20 bg-slate-200 dark:bg-slate-800 rounded-2xl w-full" />
      <div className="h-20 bg-slate-200 dark:bg-slate-800 rounded-2xl w-full" />
    </div>
  </div>
);

const queryClient = new QueryClient();

const App: React.FC = () => {
  const { 
    onboarded, currentUser, settings, fetchInitialData, 
    setActivePatient, activePatientId, setupRealtimeListeners, doses, 
    connections, medications, registeredUsers, refillRequests,
    updatePassword, logout, updateShowIntro, showIntro, setShowIntro,
    supabaseOffline
  } = usePharmaviaStore();
  
  const [activeTab, setActiveTab] = useState('oggi');
  const [isAddingMed, setIsAddingMed] = useState(false);
  const [editMedId, setEditMedId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(true);
  const [legalType, setLegalType] = useState<'privacy' | 'terms' | 'impressum' | 'accountDeletion'>('privacy');


  // Expose navigation to window for deep links from Profile
  useEffect(() => {
    (window as any).navigateTo = (tab: string, subType?: any) => {
      setActiveTab(tab);
      if (subType) setLegalType(subType);
    };
  }, []);
  
  useEffect(() => {
    // Failsafe: reset loading state on mount to prevent stuck UI
    usePharmaviaStore.setState({ isInitialDataLoading: false });
  }, []);

  const [resetPass, setResetPass] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  const syncRef = useRef(false);
  const notifiedDosesRef = useRef<Set<string>>(new Set());
  const notifiedInternalNotifsRef = useRef<Set<string>>(new Set());

  // Request notification permission
  useEffect(() => {
    if (onboarded && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }
  }, [onboarded]);

  // Global monitoring for missed doses (Caregiver Alert tracking only, no banner)
  useEffect(() => {
    if (onboarded && currentUser?.role === UserRole.CAREGIVER) {
      const timer = setInterval(() => {
        const now = new Date();
        const todayStr = format(now, 'yyyy-MM-dd');
        
        const connectedPatientIds = connections
          .filter(c => c.caregiverId === currentUser.id && c.permissions.view)
          .map(c => c.patientId);
        
        const allRelevantDoses = doses.filter(d => 
          (connectedPatientIds.includes(d.patientId) || d.patientId === currentUser.id) && 
          d.date === todayStr && 
          d.status === DoseStatus.SCHEDULED
        );

        for (const dose of allRelevantDoses) {
          // Fix: Replace date-fns parse with native Date for better compatibility
          const doseTime = new Date(`${todayStr}T${dose.time}:00`);
          const diff = differenceInMinutes(now, doseTime);
          
          if (!notifiedDosesRef.current.has(dose.id)) {
            // Patient's own dose notification (exactly at time or slightly after)
            if (dose.patientId === currentUser.id && diff >= 0 && diff < 10) {
              if ('Notification' in window && Notification.permission === 'granted') {
                new Notification(`Promemoria Farmaco`, {
                  body: `È il momento di prendere ${dose.medicationName} (${dose.dosage})`,
                  icon: '/icon-192x192.png'
                });
              }
              notifiedDosesRef.current.add(dose.id);
            } 
            // Caregiver alert for missed dose (5+ mins late)
            else if (dose.patientId !== currentUser.id && diff >= 5) {
              if ('Notification' in window && Notification.permission === 'granted') {
                const conn = connections.find(c => c.patientId === dose.patientId);
                const patientName = conn ? conn.patientName : 'Paziente';
                
                new Notification(`PharmaVia: Dose Saltata`, {
                  body: `${patientName} ha saltato la dose di ${dose.medicationName} delle ${dose.time}`,
                  icon: '/icon-192x192.png'
                });
              }
              notifiedDosesRef.current.add(dose.id);
            }
          }
        }
      }, 30000);
      return () => clearInterval(timer);
    }
  }, [onboarded, currentUser, doses, connections]);

  // Dose reminder push notifications for patients (non-caregiver)
  useEffect(() => {
    const isPatientRole = currentUser?.role === UserRole.BASE_PATIENT || currentUser?.role === UserRole.HUB_PATIENT;
    if (!onboarded || !isPatientRole || !currentUser?.id) return;

    const timer = setInterval(() => {
      const now = new Date();
      const todayStr = format(now, 'yyyy-MM-dd');

      const myScheduledDoses = doses.filter(d =>
        d.patientId === currentUser.id &&
        d.date === todayStr &&
        d.status === DoseStatus.SCHEDULED
      );

      for (const dose of myScheduledDoses) {
        if (notifiedDosesRef.current.has(dose.id)) continue;
        const doseTime = new Date(`${todayStr}T${dose.time}:00`);
        const minsUntilDose = differenceInMinutes(doseTime, now); // positive = future
        // Notify from 5 mins before up to 2 mins after scheduled time
        if (minsUntilDose >= -2 && minsUntilDose <= 5) {
          if ('Notification' in window && Notification.permission === 'granted') {
            const body = minsUntilDose > 0
              ? `Tra ${minsUntilDose} min: ${dose.medicationName} (${dose.dosage})`
              : `Adesso: ${dose.medicationName} (${dose.dosage})`;
            new Notification('Promemoria Farmaco', { body, icon: '/icon-192x192.png' });
          }
          notifiedDosesRef.current.add(dose.id);
        }
      }
    }, 30000);

    return () => clearInterval(timer);
  }, [onboarded, currentUser?.id, currentUser?.role, doses]);
  const { notifications } = usePharmaviaStore();
  useEffect(() => {
    if (onboarded && notifications.length > 0) {
      // Find the most recent unread notification that we haven't notified about yet
      const latest = notifications[0]; 
      if (!latest.read && !notifiedInternalNotifsRef.current.has(latest.id)) {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(`PharmaVia: ${latest.title}`, {
            body: latest.message,
            icon: '/icon-192x192.png'
          });
        }
        notifiedInternalNotifsRef.current.add(latest.id);
      }
      
      // Cleanup ref for old notifications not in current list
      const currentIds = new Set(notifications.map(n => n.id));
      for (const id of notifiedInternalNotifsRef.current) {
        if (!currentIds.has(id)) {
          notifiedInternalNotifsRef.current.delete(id);
        }
      }
    }
  }, [onboarded, notifications]);

  useEffect(() => {
    if (onboarded && currentUser?.id) {
      if (!syncRef.current) {
        syncRef.current = true;
        const cleanup = setupRealtimeListeners();
        const failsafe = setTimeout(() => setIsSyncing(false), 3000);
        fetchInitialData(true)
          .catch(err => {
            console.error("Initial data sync failed, will retry on next auth change:", err);
            // Reset syncRef to allow retry on next dependency change
            syncRef.current = false;
          })
          .finally(() => {
            clearTimeout(failsafe);
            setIsSyncing(false);
          });
        return () => { cleanup && cleanup(); clearTimeout(failsafe); };
      }
    } else {
      setIsSyncing(false);
      syncRef.current = false;
    }
  }, [onboarded, currentUser?.id]);

  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'it-IT';
    window.speechSynthesis.speak(utterance);
  };

  // Public routes accessible even without login
  const publicTabs = ['legal', 'support', 'about'];
  const isPublicRoute = publicTabs.includes(activeTab);

  if ((!onboarded || !currentUser?.id) && !isPublicRoute) {
    return <Onboarding />;
  }

  if (isSyncing && !isPublicRoute) {
    return (
      <div className={`h-screen flex flex-col items-center justify-center space-y-6 transition-colors duration-500 ${settings.isDarkMode ? 'bg-[#041a11]' : 'bg-[#f8fafc]'}`}>
        <Heart size={64} className="text-emerald-500 animate-pulse" fill="currentColor" />
        <p className={`text-[11px] font-black uppercase tracking-[0.4em] opacity-30 ${settings.isDarkMode ? 'text-emerald-500' : 'text-slate-400'}`}>PharmaVia Secure Sync...</p>
      </div>
    );
  }

  if (currentUser?.registrationStatus === 'provisioned' && !isPublicRoute) {
    const handleForceReset = async (e: React.FormEvent) => {
       e.preventDefault();
       setResetError('');
       if (resetPass !== resetConfirm) { setResetError("LE PASSWORD NON COINCIDONO"); return; }
       if (resetPass.length < 6) { setResetError("MINIMO 6 CARATTERI"); return; }
       setResetLoading(true);
       const res = await updatePassword(resetPass);
       if (res.success) {
          setResetSuccess(true);
          logout();
       } else {
          setResetError(res.error || "ERRORE AGGIORNAMENTO");
          setResetLoading(false);
       }
    };

    return (
      <div className={`h-screen flex flex-col p-10 justify-center items-center text-center space-y-12 animate-in fade-in duration-500 transition-colors duration-500 ${settings.isDarkMode ? 'bg-[#041a11]' : 'bg-[#f8fafc]'}`} onClick={(e) => {
        if (settings.ttsEnabled) {
          const target = e.target as HTMLElement;
          const text = target.innerText || target.getAttribute('aria-label');
          if (text) speak(text);
        }
      }}>
         <div className="space-y-6">
            <div className={`mx-auto p-6 bg-amber-500/10 rounded-md text-amber-500 w-fit shadow-lg ${settings.isDarkMode ? '' : 'bg-amber-50 border border-amber-100'}`}><Sparkles size={56} /></div>
            <div className="space-y-2">
               <h2 className={`text-4xl font-black tracking-tighter leading-tight ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Benvenuto nell'Hub!</h2>
               <p className={`text-[10px] font-black uppercase tracking-[0.3em] px-8 ${settings.isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>Sicurezza di primo accesso. Scegli la tua password definitiva.</p>
            </div>
         </div>
         <form onSubmit={handleForceReset} className="w-full max-w-sm space-y-5">
            {resetError && <div className="p-5 bg-red-500/10 border border-red-500/30 text-red-500 rounded-xl text-[10px] font-black uppercase tracking-widest animate-pulse">{resetError}</div>}
            <div className="relative group">
               <Lock className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-emerald-500 transition-colors" size={20} />
               <input type="password" placeholder="Nuova Password" value={resetPass} onChange={e => setResetPass(e.target.value)} className={`w-full p-6 pl-16 rounded-md border-2 font-bold outline-none focus:border-emerald-500 transition-all shadow-inner ${settings.isDarkMode ? 'border-emerald-900/30 bg-emerald-950/20 text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
            </div>
            <div className="relative group">
               <Check className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-emerald-500 transition-colors" size={20} />
               <input type="password" placeholder="Conferma Password" value={resetConfirm} onChange={e => setResetConfirm(e.target.value)} className={`w-full p-6 pl-16 rounded-md border-2 font-bold outline-none focus:border-emerald-500 transition-all shadow-inner ${settings.isDarkMode ? 'border-emerald-900/30 bg-emerald-950/20 text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
            </div>
            <button type="submit" disabled={resetLoading} className="w-full py-7 bg-emerald-500 text-white rounded-md font-black text-xl shadow-2xl active:scale-95 disabled:opacity-30 transition-all flex items-center justify-center space-x-3">
               {resetLoading ? <Loader2 className="animate-spin" /> : <span>Attiva Account Hub</span>}
            </button>
            <button 
               type="button"
               onClick={() => logout()}
               className={`w-full py-4 text-[10px] font-black uppercase tracking-[0.2em] opacity-40 hover:opacity-100 transition-opacity ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
               Annulla e Torna al Login
            </button>
         </form>
      </div>
    );
  }

  if (currentUser?.role === UserRole.SUPER_ADMIN && !isPublicRoute) return <QueryClientProvider client={queryClient}><Suspense fallback={<ScreenSkeleton />}><AdminDashboard /></Suspense></QueryClientProvider>;
  if (currentUser?.role === UserRole.PHARMACY_ADMIN && !isPublicRoute) return <QueryClientProvider client={queryClient}><Suspense fallback={<ScreenSkeleton />}><PharmacyDashboard /></Suspense></QueryClientProvider>;

  const renderScreen = () => {
    return (
      <Suspense fallback={<ScreenSkeleton />}>
        {(() => {
          if (isAddingMed) return <AddMedication editMedicationId={editMedId} onClose={() => { setIsAddingMed(false); setEditMedId(null); }} />;
          
          if (currentUser?.role === UserRole.CAREGIVER && !activePatientId && activeTab === 'oggi') {
            return <CaregiverTab onPatientSelect={(id) => setActivePatient(id)} />;
          }

          switch (activeTab) {
            case 'oggi': return <Oggi onAddClick={() => setIsAddingMed(true)} onNavigateToTerapia={() => setActiveTab('terapia')} onNavigateToSalute={() => setActiveTab('salute')} />;
            case 'terapia': return <Terapia onAddClick={(id) => { setEditMedId(id || null); setIsAddingMed(true); }} />;
            case 'salute': return <Salute onBack={() => setActiveTab('oggi')} />;
            case 'bacheca': return <Bacheca />;
            case 'profilo': return <Profile />;
            case 'support': return <Support onBack={() => setActiveTab(currentUser?.id ? 'profilo' : 'oggi')} />;
            case 'legal': return <Legal onBack={() => setActiveTab(currentUser?.id ? 'profilo' : 'oggi')} type={legalType as any} />;
            case 'about': return <About onBack={() => setActiveTab(currentUser?.id ? 'profilo' : 'oggi')} />;
            default: return <Oggi onAddClick={() => setIsAddingMed(true)} onNavigateToTerapia={() => setActiveTab('terapia')} onNavigateToSalute={() => setActiveTab('salute')} />;
          }
        })()}
      </Suspense>
    );
  };

  return (
    <QueryClientProvider client={queryClient}>
      <div className={`flex flex-col h-screen max-w-md mx-auto relative overflow-hidden transition-all duration-500 ${settings.isDarkMode ? 'dark bg-[#041a11]' : 'bg-[#f8fafc]'} ${settings.largeText ? 'large-text' : ''}`} onClick={(e) => {
        if (settings.ttsEnabled) {
          const target = e.target as HTMLElement;
          const text = target.innerText || target.getAttribute('aria-label');
          if (text) speak(text);
        }
      }}>
        <Toast />
        
        {supabaseOffline && (
          <div className="absolute top-4 left-4 right-4 z-50 bg-red-500 text-white rounded-xl py-3 px-4 shadow-xl flex items-center justify-between border border-red-600 animate-bounce">
            <div className="flex items-center space-x-2">
              <ShieldAlert size={16} className="shrink-0" />
              <span className="text-[10px] font-bold tracking-wider uppercase">Hub Offline (Failed to Fetch)</span>
            </div>
            <button 
              onClick={() => fetchInitialData(true)} 
              className="text-[9px] bg-white text-red-600 font-extrabold px-3 py-1.5 rounded-lg hover:bg-slate-100 uppercase tracking-widest active:scale-95 transition-all cursor-pointer"
            >
              Riprova
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto pb-24 px-4 pt-6 no-scrollbar">{renderScreen()}</main>
        
        {!isAddingMed && currentUser?.id && (
          <Suspense fallback={<div className="h-20 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800" />}>
            <BottomNav activeTab={activeTab} setActiveTab={(t) => { setActiveTab(t); if(t !== 'oggi') setActivePatient(null); }} />
          </Suspense>
        )}
        {showIntro && currentUser?.id && (
          <Suspense fallback={null}>
            <Intro onClose={() => setShowIntro(false)} />
          </Suspense>
        )}
      </div>
    </QueryClientProvider>
  );
};

export default App;
