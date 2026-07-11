
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { usePharmaviaStore } from './store';
import Onboarding from './screens/Onboarding';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserRole, DoseStatus } from './types';
import type { UserProfile } from './types';
import { Loader2, Heart, Sparkles, Lock, Check, Bell, X, ShieldAlert, RefreshCw } from 'lucide-react';
import { format, differenceInMinutes } from 'date-fns';
import { supabase } from './supabaseClient';
import ScreenErrorBoundary from './components/ScreenErrorBoundary';

// ── Error Boundary imported from components/ScreenErrorBoundary.tsx

// Capture URL token type before Supabase processes and removes it from the URL.
// Must be module-level so it runs before any React rendering.
const _initialUrlAuthType = (() => {
  if (typeof window === 'undefined') return 'none' as const;
  const all = window.location.hash + window.location.search;
  if (all.includes('type=invite')) return 'invite' as const;
  if (all.includes('type=recovery')) return 'recovery' as const;
  return 'none' as const;
})();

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

// ─── Set Password Screen (invite & password-recovery flows) ──────────────────
const SetPassword: React.FC<{
  type: 'invite' | 'recovery';
  onComplete: () => void;
}> = ({ type, onComplete }) => {
  const { settings } = usePharmaviaStore();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('LE PASSWORD NON COINCIDONO'); return; }
    if (password.length < 8) { setError('MINIMO 8 CARATTERI'); return; }
    setLoading(true);
    try {
      // Step 1: set the password — completes the invite/recovery token
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      // Step 2: get the now-active session
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) throw new Error('Sessione non valida. Riprova.');

      // Step 3: mark profile as active in the database
      await supabase.from('profiles')
        .update({ registration_status: 'active' })
        .eq('id', session.user.id);

      // Step 4: fetch full profile and set user as onboarded
      const { data: profile, error: profileError } = await supabase
        .from('profiles').select('*').eq('id', session.user.id).single();
      if (profileError || !profile) throw new Error('Profilo non trovato. Contatta il supporto.');

      const userObj: UserProfile = {
        id: profile.id,
        name: profile.name || session.user.user_metadata?.full_name || 'Utente',
        email: (profile.email || session.user.email || '').toLowerCase(),
        role: profile.role as UserRole,
        status: 'active',
        registrationStatus: 'active',
        subscriptionStatus: (profile.subscription_status || 'inactive') as any,
        patientCode: profile.patient_code,
        pharmacyId: profile.pharmacy_id,
        phone: profile.phone,
        taxCode: profile.tax_code,
        avatarUrl: profile.avatar_url,
        showIntro: profile.show_intro ?? true,
        loyaltyCardNumber: profile.loyalty_card_number,
      };
      usePharmaviaStore.setState({ onboarded: true, currentUser: userObj, showIntro: userObj.showIntro });
      onComplete();
    } catch (err: any) {
      setError(err.message?.toUpperCase() || 'ERRORE. RIPROVA.');
    } finally {
      setLoading(false);
    }
  };

  const dark = settings.isDarkMode;
  return (
    <div className={`h-screen flex flex-col items-center justify-center p-8 transition-colors duration-500 ${
      dark ? 'bg-[#041a11] text-white' : 'bg-[#f8fafc] text-slate-900'
    }`}>
      <div className="w-full max-w-sm space-y-8 animate-in fade-in slide-in-from-bottom duration-700">
        <div className="flex flex-col items-center space-y-4">
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-xl rotate-3 ${
            type === 'invite' ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-amber-500 shadow-amber-500/30'
          }`}>
            {type === 'invite'
              ? <Sparkles size={32} className="text-white" />
              : <Lock size={32} className="text-white" />}
          </div>
          <h1 className="text-4xl font-black tracking-tighter">Pharma<span className="text-emerald-500">via</span></h1>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40">
            {type === 'invite' ? 'Attivazione Account' : 'Reimposta Password'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <h2 className="text-2xl font-black tracking-tight">
              {type === 'invite' ? 'Benvenuto in PharmaVia!' : 'Nuova Password'}
            </h2>
            <p className={`text-[11px] font-medium leading-relaxed ${
              dark ? 'text-white/50' : 'text-slate-500'
            }`}>
              {type === 'invite'
                ? 'Scegli una password sicura per attivare il tuo account.'
                : 'Scegli una nuova password sicura (minimo 8 caratteri).'}
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-500 font-bold text-center uppercase text-[10px] animate-pulse">
              {error}
            </div>
          )}

          <div className="relative">
            <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 ${
              dark ? 'text-white/20' : 'text-slate-300'
            }`} size={18} />
            <input
              type="password"
              placeholder="Nuova password (min. 8 caratteri)"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={`w-full p-4 pl-11 rounded-xl border-2 font-bold outline-none focus:border-emerald-500 transition-all ${
                dark ? 'bg-emerald-950/20 border-emerald-900/30 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>
          <div className="relative">
            <Check className={`absolute left-4 top-1/2 -translate-y-1/2 ${
              dark ? 'text-white/20' : 'text-slate-300'
            }`} size={18} />
            <input
              type="password"
              placeholder="Conferma password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              className={`w-full p-4 pl-11 rounded-xl border-2 font-bold outline-none focus:border-emerald-500 transition-all ${
                dark ? 'bg-emerald-950/20 border-emerald-900/30 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <button
            type="submit"
            disabled={loading || !password || !confirm}
            className="w-full py-5 bg-emerald-500 text-white rounded-xl font-black text-lg shadow-xl shadow-emerald-500/20 active:scale-95 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
          >
            {loading
              ? <Loader2 className="animate-spin" size={20} />
              : <span>{type === 'invite' ? 'Attiva il Mio Account' : 'Salva Nuova Password'}</span>}
          </button>
        </form>
      </div>
    </div>
  );
};

const queryClient = new QueryClient();

const App: React.FC = () => {
  const { 
    onboarded, currentUser, settings, fetchInitialData, 
    setActivePatient, activePatientId, setupRealtimeListeners, doses, 
    connections, medications, registeredUsers, refillRequests,
    updatePassword, logout, updateShowIntro, showIntro, setShowIntro,
    supabaseOffline, setToast
  } = usePharmaviaStore();
  
  const [activeTab, setActiveTab] = useState('oggi');
  const [isAddingMed, setIsAddingMed] = useState(false);
  const [editMedId, setEditMedId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(true);
  const [legalType, setLegalType] = useState<'privacy' | 'terms' | 'impressum' | 'accountDeletion'>('privacy');
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  // Stripe checkout return state
  const [checkoutStatus, setCheckoutStatus] = useState<'idle' | 'verifying' | 'success' | 'error'>('idle');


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

  // ── Stripe Checkout return handler ────────────────────────────────────────
  // This runs at the App level (not Profile) so it fires on ANY tab after
  // Stripe redirects back. It calls sync-subscription immediately, then
  // polls fetchInitialData until subscription_status becomes 'active'.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get('checkout');
    if (!checkout) return;
    // Strip the params from the URL immediately so a refresh doesn't re-trigger
    window.history.replaceState({}, '', window.location.pathname);

    if (checkout === 'cancelled') {
      setToast('Pagamento annullato. Puoi riprovare dal tuo Profilo.', 'info');
      setActiveTab('profilo');
      return;
    }

    if (checkout === 'success') {
      setActiveTab('profilo');
      setCheckoutStatus('verifying');

      // Call sync-subscription Edge Function immediately — this is the reliable
      // activation path that doesn't depend on the webhook arriving in time.
      const activate = async () => {
        try {
          const { data, error } = await supabase.functions.invoke('sync-subscription', { body: {} });
          if (!error && (data?.activated || data?.already_active)) {
            // Refresh store state so patientCode and subscriptionStatus update
            await usePharmaviaStore.getState().fetchInitialData(true);
            setCheckoutStatus('success');
            setToast('🎉 Abbonamento attivato! Il tuo codice PV è pronto nel Profilo.', 'success');
            setTimeout(() => setCheckoutStatus('idle'), 3000);
            return;
          }
          // If Edge Function not deployed yet (e.g. first deploy), fall back to polling
          console.warn('[checkout] sync-subscription failed, falling back to polling:', error, data);
        } catch (e) {
          console.warn('[checkout] sync-subscription error, falling back to polling:', e);
        }

        // Fallback: poll fetchInitialData for up to 30s
        let tries = 0;
        const poll = setInterval(async () => {
          tries++;
          await usePharmaviaStore.getState().fetchInitialData(true);
          const sub = usePharmaviaStore.getState().currentUser?.subscriptionStatus;
          if (sub === 'active') {
            clearInterval(poll);
            setCheckoutStatus('success');
            setToast('🎉 Abbonamento attivato! Il tuo codice PV è pronto nel Profilo.', 'success');
            setTimeout(() => setCheckoutStatus('idle'), 3000);
          } else if (tries >= 10) {
            clearInterval(poll);
            setCheckoutStatus('error');
            setToast('Pagamento ricevuto ma attivazione in corso. Riapri l\'app tra 1 minuto.', 'info');
          }
        }, 3000);
      };

      // Wait until the user session is ready before calling the Edge Function
      if (onboarded && currentUser?.id) {
        activate();
      } else {
        // Session not ready — poll every 500ms for up to 5 seconds then call
        let tries = 0;
        const wait = setInterval(() => {
          const s = usePharmaviaStore.getState();
          if (s.onboarded && s.currentUser?.id) { clearInterval(wait); activate(); }
          if (++tries > 10) clearInterval(wait);
        }, 500);
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Invite / recovery link handler ────────────────────────────────────────
  // Supabase processes the URL tokens asynchronously (especially PKCE flow).
  // We wait for the session to be ready, then show the SetPassword screen.
  useEffect(() => {
    if (_initialUrlAuthType !== 'none') {
      // Immediate check — implicit flow already processed before React mounted
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          setAuthFlowSession(session);
          window.history.replaceState({}, '', window.location.pathname);
        }
      });
      // Also subscribe in case PKCE code exchange hasn't finished yet.
      // PASSWORD_RECOVERY is the specific event Supabase fires for type=recovery links.
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'PASSWORD_RECOVERY') && session) {
          setAuthFlowSession(session);
          window.history.replaceState({}, '', window.location.pathname);
        }
      });
      return () => subscription.unsubscribe();
    }
    // Fallback: user refreshed the page after clicking the invite link.
    // URL tokens are gone but the Supabase session is still in localStorage.
    // Detect this by checking for a session where registration_status is still 'invited'.
    if (!onboarded) {
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (!session) return;
        const { data: profile } = await supabase
          .from('profiles')
          .select('registration_status')
          .eq('id', session.user.id)
          .single();
        if (profile?.registration_status === 'invited') {
          setAuthFlowType('invite');
          setAuthFlowSession(session);
        }
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [resetPass, setResetPass] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  // Auth flow state for invite/recovery email links
  const [authFlowType, setAuthFlowType] = useState<'none' | 'invite' | 'recovery'>(_initialUrlAuthType);
  const [authFlowSession, setAuthFlowSession] = useState<any>(null);

  // Permanent listener for PASSWORD_RECOVERY event emitted by the Supabase client
  // after it completes a PKCE code exchange (when ?code= is in the URL instead of #type=recovery).
  // This runs regardless of _initialUrlAuthType so PKCE recovery links always work.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        setAuthFlowType('recovery');
        setAuthFlowSession(session);
        window.history.replaceState({}, '', window.location.pathname);
      }
    });
    return () => subscription.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const syncRef = useRef(false);
  const notifiedDosesRef = useRef<Set<string>>(new Set());
  const notifiedInternalNotifsRef = useRef<Set<string>>(new Set());
  // Must be declared here (before any early returns) to satisfy Rules of Hooks
  const tabSwipeRef = useRef<{ startX: number; startY: number }>({ startX: 0, startY: 0 });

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
              // Use Edge Function: creates a DB notification (persisted) + sends
              // a web push so the reminder arrives even when the app is backgrounded.
              supabase.functions.invoke('send-push', {
                body: {
                  userId: currentUser.id,
                  title: 'Promemoria Farmaco',
                  body: `È il momento di prendere ${dose.medicationName} (${dose.dosage})`,
                  url: '/',
                  notification: {
                    title: 'Promemoria Farmaco',
                    message: `È il momento di prendere ${dose.medicationName} (${dose.dosage})`,
                    type: 'system',
                  },
                },
              }).catch(() => {});
              notifiedDosesRef.current.add(dose.id);
            } 
            // Caregiver alert for missed dose (5+ mins late)
            else if (dose.patientId !== currentUser.id && diff >= 5) {
              const conn = connections.find(c => c.patientId === dose.patientId);
              const patientName = conn ? conn.patientName : 'Paziente';
              // Send push to the caregiver (currentUser) via Edge Function
              supabase.functions.invoke('send-push', {
                body: {
                  userId: currentUser.id,
                  title: '⚠️ Dose Saltata',
                  body: `${patientName} ha saltato la dose di ${dose.medicationName} delle ${dose.time}`,
                  url: '/',
                  notification: {
                    title: '⚠️ Dose Saltata',
                    message: `${patientName} non ha preso ${dose.medicationName} (${dose.dosage}) alle ${dose.time}. Controlla nel Caregiver Hub.`,
                    type: 'system',
                  },
                },
              }).catch(() => {});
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
          const body = minsUntilDose > 0
            ? `Tra ${minsUntilDose} min: ${dose.medicationName} (${dose.dosage})`
            : `Adesso: ${dose.medicationName} (${dose.dosage})`;
          // Use Edge Function: creates a DB notification (shown in the notification
          // centre) + sends a web push so the reminder works when app is backgrounded.
          supabase.functions.invoke('send-push', {
            body: {
              userId: currentUser.id,
              title: 'Promemoria Farmaco',
              body,
              url: '/',
              notification: {
                title: 'Promemoria Farmaco',
                message: body,
                type: 'system',
              },
            },
          }).catch(() => {});
          notifiedDosesRef.current.add(dose.id);
        }
      }
    }, 30000);

    return () => clearInterval(timer);
  }, [onboarded, currentUser?.id, currentUser?.role, doses]);
  const { notifications } = usePharmaviaStore();
  const initialNotifsSeededRef = useRef(false);
  useEffect(() => {
    // Wait until initial sync completes so we don't re-fire pushes for
    // notifications the user has already seen in a previous session.
    if (isSyncing) return;
    if (!onboarded) return;

    if (!initialNotifsSeededRef.current) {
      // Seed the ref with every currently-known notification ID.
      // This prevents firing a push on app open for stale unread notifications.
      notifications.forEach(n => notifiedInternalNotifsRef.current.add(n.id));
      initialNotifsSeededRef.current = true;
      return; // Don't fire any push this round
    }

    if (notifications.length > 0) {
      // Only fire a push for genuinely new notifications (arrived via realtime)
      const latest = notifications[0];
      if (!latest.read && !notifiedInternalNotifsRef.current.has(latest.id)) {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(`PharmaVia: ${latest.title}`, {
            body: latest.message,
            icon: '/icons/icon-192.png'
          });
        }
        // Also show an in-app toast so the user sees it while the app is open
        // (the store realtime handler also calls setToast; the store's setToast
        // de-dupes by message so a second call for the same text is a no-op)
        setToast(`${latest.title}: ${latest.message}`, 'info');
        notifiedInternalNotifsRef.current.add(latest.id);
      }

      // Cleanup ref for notifications no longer in the list
      const currentIds = new Set(notifications.map(n => n.id));
      for (const id of notifiedInternalNotifsRef.current) {
        if (!currentIds.has(id)) notifiedInternalNotifsRef.current.delete(id);
      }
    }
  }, [onboarded, notifications, isSyncing]);

  useEffect(() => {
    if (onboarded && currentUser?.id) {
      if (!syncRef.current) {
        syncRef.current = true;
        // Always show the loading gate during the initial sync so screens never
        // render with empty arrays — this matters both on first mount and after
        // a logout + re-login where isSyncing was previously reset to false.
        setIsSyncing(true);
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
            // Register push subscription for ALL authenticated users so they
            // receive background push notifications even when the app is closed.
            // Patients need push for hub/caregiver events; caregivers need it
            // for missed-dose alerts and request approvals.
            usePharmaviaStore.getState().subscribeToPush();
          });
        return () => { cleanup && cleanup(); clearTimeout(failsafe); };
      }
    } else {
      setIsSyncing(false);
      syncRef.current = false;
    }
  }, [onboarded, currentUser?.id]);

  // ── iOS PWA background → foreground recovery ────────────────────────────────
  // When an iOS PWA wakes from background the network is not immediately ready.
  // Re-sync on visibilitychange so stale data and "hub offline" states recover
  // automatically without the user needing to manually tap "Riprova".
  useEffect(() => {
    if (!onboarded || !currentUser?.id) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        // 600 ms grace period for iOS WiFi to reconnect before fetching
        setTimeout(() => {
          fetchInitialData(true);
          // Also refresh notifications specifically so cleared notifications
          // don't re-appear from localStorage if the DB delete hasn't landed yet
          usePharmaviaStore.getState().fetchNotifications(0);
          // Re-register push subscription in case the browser renewed the endpoint
          // while the app was in the background.
          usePharmaviaStore.getState().subscribeToPush();
          usePharmaviaStore.setState({ supabaseOffline: false });
        }, 600);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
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

  // ── Invite / recovery flow (must come before the Onboarding check) ─────────
  if (authFlowType !== 'none' && !onboarded) {
    if (!authFlowSession) {
      // Still waiting for Supabase to complete the token exchange
      return (
        <div className={`h-screen flex flex-col items-center justify-center space-y-6 transition-colors duration-500 ${
          settings.isDarkMode ? 'bg-[#041a11]' : 'bg-[#f8fafc]'
        }`}>
          <Loader2 size={40} className="text-emerald-500 animate-spin" />
          <p className={`text-[11px] font-black uppercase tracking-[0.4em] opacity-30 ${
            settings.isDarkMode ? 'text-emerald-500' : 'text-slate-400'
          }`}>Verifica in corso...</p>
        </div>
      );
    }
    return <SetPassword type={authFlowType} onComplete={() => setAuthFlowType('none')} />;
  }

  if ((!onboarded || !currentUser?.id) && !isPublicRoute) {
    return <Onboarding />;
  }

  if (isSyncing && !isPublicRoute) {
    return (
      <div className={`h-screen flex flex-col items-center justify-center space-y-6 transition-colors duration-500 ${settings.isDarkMode ? 'bg-[#041a11]' : 'bg-[#f8fafc]'}`}>
        <img src="/pharmavia-logo.png" alt="PharmaVia" className="w-48 animate-pulse" />
        <p className={`text-[11px] font-black uppercase tracking-[0.4em] opacity-30 ${settings.isDarkMode ? 'text-emerald-500' : 'text-slate-400'}`}>Secure Sync...</p>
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

  // ── Horizontal swipe to switch tabs (handlers only — ref declared above early returns) ──
  const patientTabOrder = ['oggi', 'terapia', 'salute', 'bacheca', 'profilo'];
  const caregiverTabOrder = ['oggi', 'bacheca', 'profilo'];

  const handleTabSwipeStart = (e: React.TouchEvent) => {
    tabSwipeRef.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY };
  };

  const handleTabSwipeEnd = (e: React.TouchEvent) => {
    if (isAddingMed) return;
    const deltaX = e.changedTouches[0].clientX - tabSwipeRef.current.startX;
    const deltaY = e.changedTouches[0].clientY - tabSwipeRef.current.startY;
    // Ignore: not horizontal enough, or too short
    if (Math.abs(deltaX) < 80 || Math.abs(deltaX) < Math.abs(deltaY) * 2) return;
    const order = currentUser?.role === UserRole.CAREGIVER ? caregiverTabOrder : patientTabOrder;
    const idx = order.indexOf(activeTab);
    if (idx === -1) return;
    if (deltaX < 0 && idx < order.length - 1) {
      const next = order[idx + 1];
      setSwipeDirection('left');
      setActiveTab(next);
      if (next !== 'oggi') setActivePatient(null);
    } else if (deltaX > 0 && idx > 0) {
      const prev = order[idx - 1];
      setSwipeDirection('right');
      setActiveTab(prev);
      if (prev !== 'oggi') setActivePatient(null);
    }
  };

  const renderScreen = () => {
    return (
      <Suspense fallback={<ScreenSkeleton />}>
        {(() => {
          if (isAddingMed) return <AddMedication editMedicationId={editMedId} onClose={() => { setIsAddingMed(false); setEditMedId(null); }} />;
          
          if (currentUser?.role === UserRole.CAREGIVER && !activePatientId && activeTab === 'oggi') {
            return <CaregiverTab onPatientSelect={(id) => setActivePatient(id)} />;
          }

          switch (activeTab) {
            case 'oggi': return (
              <ScreenErrorBoundary screenName="Oggi" onReset={() => setActiveTab('oggi')}>
                <Oggi onAddClick={() => setIsAddingMed(true)} onNavigateToTerapia={() => setActiveTab('terapia')} onNavigateToSalute={() => setActiveTab('salute')} />
              </ScreenErrorBoundary>
            );
            case 'terapia': return (
              <ScreenErrorBoundary screenName="Terapia" onReset={() => setActiveTab('oggi')}>
                <Terapia onAddClick={(id) => { setEditMedId(id || null); setIsAddingMed(true); }} />
              </ScreenErrorBoundary>
            );
            case 'salute': return (
              <ScreenErrorBoundary screenName="Salute" onReset={() => setActiveTab('oggi')}>
                <Salute onBack={() => setActiveTab('oggi')} />
              </ScreenErrorBoundary>
            );
            case 'bacheca': return (
              <ScreenErrorBoundary screenName="Bacheca" onReset={() => setActiveTab('oggi')}>
                <Bacheca />
              </ScreenErrorBoundary>
            );
            case 'profilo': return (
              <ScreenErrorBoundary screenName="Profilo" onReset={() => setActiveTab('oggi')}>
                <Profile />
              </ScreenErrorBoundary>
            );
            case 'farmacie': return (
              <ScreenErrorBoundary screenName="Farmacie" onReset={() => setActiveTab('oggi')}>
                <Farmacie />
              </ScreenErrorBoundary>
            );
            case 'support': return <Support onBack={() => setActiveTab(currentUser?.id ? 'profilo' : 'oggi')} />;
            case 'legal': return <Legal onBack={() => setActiveTab(currentUser?.id ? 'profilo' : 'oggi')} type={legalType as any} />;
            case 'about': return <About onBack={() => setActiveTab(currentUser?.id ? 'profilo' : 'oggi')} />;
            default: return (
              <ScreenErrorBoundary screenName="Oggi" onReset={() => setActiveTab('oggi')}>
                <Oggi onAddClick={() => setIsAddingMed(true)} onNavigateToTerapia={() => setActiveTab('terapia')} onNavigateToSalute={() => setActiveTab('salute')} />
              </ScreenErrorBoundary>
            );
          }
        })()}
      </Suspense>
    );
  };

  return (
    <QueryClientProvider client={queryClient}>
      <div
        className={`flex flex-col h-screen max-w-md mx-auto relative transition-all duration-500 ${settings.isDarkMode ? 'dark bg-[#041a11]' : 'bg-[#f8fafc]'} ${settings.largeText ? 'large-text' : ''}`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        onClick={(e) => {
        if (settings.ttsEnabled) {
          const target = e.target as HTMLElement;
          const text = target.innerText || target.getAttribute('aria-label');
          if (text) speak(text);
        }
      }}>
        <Toast />
        
        {/* Stripe checkout verifying overlay */}
        {checkoutStatus === 'verifying' && (
          <div className="fixed inset-0 z-[500] bg-black/80 backdrop-blur-md flex flex-col items-center justify-center space-y-6">
            <Loader2 size={48} className="text-emerald-400 animate-spin" />
            <div className="text-center space-y-2">
              <p className="text-white font-black text-xl tracking-tight">Verifica pagamento...</p>
              <p className="text-emerald-400/70 text-[11px] font-bold uppercase tracking-widest">Attivazione abbonamento in corso</p>
            </div>
          </div>
        )}
        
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

        <main
          className="flex-1 overflow-y-auto no-scrollbar px-4 pt-6"
          style={{ paddingBottom: 'max(calc(env(safe-area-inset-bottom, 0px) + 7rem), 7rem)' }}
          onTouchStart={handleTabSwipeStart}
          onTouchEnd={handleTabSwipeEnd}
        >
          {/* key=activeTab forces a remount on tab change so the animation class re-fires */}
          <div
            key={activeTab}
            className={`h-full ${
              swipeDirection === 'left' ? 'animate-in slide-in-from-right duration-300' :
              swipeDirection === 'right' ? 'animate-in slide-in-from-left duration-300' :
              'animate-in fade-in duration-200'
            }`}
          >
            {renderScreen()}
          </div>
        </main>
        
        {!isAddingMed && currentUser?.id && (
          <Suspense fallback={<div className="h-20 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800" />}>
            <BottomNav activeTab={activeTab} setActiveTab={(t) => { setSwipeDirection(null); setActiveTab(t); if(t !== 'oggi') setActivePatient(null); }} />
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
