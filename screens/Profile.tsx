
import React, { useState, useMemo, useRef } from 'react';
import { 
  User, ShieldCheck, Copy, Check, RefreshCw, LogOut, 
  SunMoon, Info, ShoppingBag, Mail, ShieldAlert,
  Bell, Languages, Camera, Loader2, Key, Users, Activity,
  ChevronRight, X, Euro, BadgeCheck, Edit3, Settings2, 
  Link as LinkIcon, ShieldX, CheckCircle2, ShieldAlert as AlertIcon,
  UserMinus, HelpCircle, Scale, FileText, Volume2
} from 'lucide-react';
import { usePharmaviaStore } from '../store';
import PatientNotifs from '../components/PatientNotifs';
import { UserRole } from '../types';
import { format, differenceInYears } from 'date-fns';
import { extractBirthDateFromCF } from '../utils/codiceFiscale';

const Profile: React.FC = () => {
  const { 
    settings, updateSettings, logout, currentUser, subscribe, cancelSubscription,
    generatePatientCode, requests, pharmacies, requestHubDisconnection,
    connections, hubRequests, updateAvatar, deleteConnection, updateConnection,
    sendConnectionRequest, toggleTheme, isInitialDataLoading, deleteAccount, setToast,
    updateShowIntro, sendSOS, immediateDisconnect, updateMyProfile, subscribeToPush, exportUserData
  } = usePharmaviaStore();

  // Track live push-permission state so the toggle reflects reality after the
  // user taps it without requiring a page reload.
  const [pushGranted, setPushGranted] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );

  const handleSOS = () => {
    sendSOS();
    setToast("SOS Inviato ai caregiver collegati!", "success");
  };

  // ── SOS hold-to-trigger (2 seconds) ────────────────────────────────────
  const [sosProgress, setSosProgress] = useState(0);
  const sosIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startSOSHold = () => {
    if (sosIntervalRef.current) return;
    let p = 0;
    sosIntervalRef.current = setInterval(() => {
      p += 5;
      setSosProgress(p);
      if (p >= 100) {
        stopSOSHold();
        handleSOS();
      }
    }, 100);
  };

  const stopSOSHold = () => {
    if (sosIntervalRef.current) { clearInterval(sosIntervalRef.current); sosIntervalRef.current = null; }
    setSosProgress(0);
  };
  
  const [copySuccess, setCopySuccess] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUnlinking, setIsUnlinking] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [managingCaregiverId, setManagingCaregiverId] = useState<string | null>(null);
  // Self-edit personal data
  const [editingPersonalData, setEditingPersonalData] = useState(false);
  const [personalDataForm, setPersonalDataForm] = useState({ name: '', phone: '', email: '', deliveryAddress: '', taxCode: '' });
  const [isSavingPersonalData, setIsSavingPersonalData] = useState(false);
  const [emailChangeMsg, setEmailChangeMsg] = useState<string | null>(null);

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    const res = await deleteAccount();
    setIsDeleting(false);
    if (!res.success) {
      setToast("Errore durante la cancellazione: " + res.error, 'error');
    }
  };
  
  // Caregiver Patient Connection State
  const [pairingCode, setPairingCode] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linkSuccess, setLinkSuccess] = useState(false);

  const pendingDisconnection = useMemo(() => {
    return hubRequests.find(r => r.patientId === currentUser?.id && r.status === 'disconnection_requested');
  }, [hubRequests, currentUser]);

  const handleDisconnectRequest = async () => {
    setIsUnlinking(true);
    const res = await immediateDisconnect();
    setIsUnlinking(false);
    setConfirmingDisconnect(false);
    if (res.success) {
      setToast('Disconnesso dall\'hub con successo.', 'success');
    } else {
      setToast('Errore: ' + res.error, 'error');
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const linkedPharmacy = useMemo(() => {
    if (!currentUser?.pharmacyId) return null;
    return pharmacies.find(p => p.id === currentUser.pharmacyId);
  }, [currentUser, pharmacies]);

  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;
  const isPatient = currentUser?.role === UserRole.BASE_PATIENT || currentUser?.role === UserRole.HUB_PATIENT;
  const hasActiveSub = currentUser?.subscriptionStatus === 'active' || currentUser?.subscriptionStatus === 'cancelling';
  
  const rowBg = settings.isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200';
  const textPrimary = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const textSecondary = settings.isDarkMode ? 'text-slate-400' : 'text-slate-500';

  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'IT' ? 'it-IT' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const handleLinkPatient = async () => {
    if (!pairingCode.trim()) return;
    setIsLinking(true);
    setLinkError('');
    setLinkSuccess(false);
    const res = await sendConnectionRequest(pairingCode.toUpperCase());
    if (res.success) {
      setLinkSuccess(true);
      setPairingCode('');
      setTimeout(() => setLinkSuccess(false), 3000);
    } else {
      setLinkError(res.error || 'Errore durante il collegamento');
    }
    setIsLinking(false);
  };

  const handleCopyCode = () => {
    if (currentUser?.patientCode) {
      navigator.clipboard.writeText(currentUser.patientCode);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
    if (!ALLOWED_TYPES.includes(file.type)) {
      setToast('Solo immagini JPEG, PNG, WebP o GIF sono ammesse.', 'error');
      return;
    }
    if (file.size > MAX_BYTES) {
      setToast('Immagine troppo grande. Massimo 2 MB.', 'error');
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      await updateAvatar(reader.result as string);
      setIsUploading(false);
    };
    reader.readAsDataURL(file);
  };;

  const handleUpdatePermissions = async (caregiverId: string, newPerms: any) => {
    if (isInitialDataLoading) return;
    await updateConnection(caregiverId, newPerms);
  };

  const handleDeleteConnection = async (caregiverId: string) => {
    if (isInitialDataLoading) return;
    setCaregiverToRemove(caregiverId);
  };

  const confirmRemoveCaregiver = async () => {
    if (!caregiverToRemove) return;
    await deleteConnection(caregiverToRemove);
    if (managingCaregiverId === caregiverToRemove) setManagingCaregiverId(null);
    setCaregiverToRemove(null);
  };

  const [caregiverToRemove, setCaregiverToRemove] = useState<string | null>(null);

  const handleGenerateCode = async () => {
    if (isInitialDataLoading) return;
    await generatePatientCode();
  };

  const handleCancelSubscription = async () => {
    setIsCancelling(true);
    const res = await cancelSubscription();
    setIsCancelling(false);
    setConfirmingCancel(false);
    if (res.success) {
      setToast('Abbonamento disdetto. Rimarrà attivo fino alla scadenza del periodo.', 'info');
    } else {
      setToast('Errore: ' + res.error, 'error');
    }
  };

  const toggleSetting = (key: keyof typeof settings) => updateSettings({ [key]: !settings[key] });

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-500 px-1" onClick={(e) => {
      if (settings.ttsEnabled) {
        const target = e.target as HTMLElement;
        const text = target.innerText || target.getAttribute('aria-label');
        if (text) speak(text);
      }
    }}>
      <header className="flex justify-between items-start pt-8">
        <div className="flex items-center space-x-5">
          <div 
            onClick={() => fileInputRef.current?.click()}
            className="w-20 h-20 rounded-xl bg-brand-primary flex items-center justify-center text-white shadow-xl relative cursor-pointer group overflow-hidden shrink-0"
          >
            {currentUser?.avatarUrl ? (
              <img src={currentUser.avatarUrl} className="w-full h-full object-cover" alt="avatar" />
            ) : (
              <User size={32} />
            )}
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
               {isUploading ? <Loader2 className="animate-spin" /> : <Camera size={20} />}
            </div>
            <input type="file" ref={fileInputRef} onChange={handleAvatarChange} className="hidden" accept="image/*" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
               <h2 className={`text-2xl font-black tracking-tighter truncate ${textPrimary}`}>{currentUser?.name}</h2>
               {hasActiveSub && <BadgeCheck size={18} className="text-brand-primary shrink-0" fill="currentColor" />}
            </div>
            <div className={`flex items-center space-x-2 mt-1 opacity-60 ${textSecondary}`}>
               <Mail size={12} className="shrink-0" />
               <p className="text-[10px] font-bold uppercase tracking-widest truncate">{currentUser?.email}</p>
            </div>
            {linkedPharmacy ? (
              <div 
                onClick={() => setConfirmingDisconnect(true)}
                className={`mt-3 inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${settings.isDarkMode ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' : 'bg-emerald-50 border-emerald-100 text-emerald-600'}`}
              >
                <ShoppingBag size={14} className={pendingDisconnection ? 'animate-pulse' : ''} />
                <span className="text-[9px] font-black uppercase tracking-wider truncate max-w-[120px]">{linkedPharmacy.name}</span>
                {pendingDisconnection ? <RefreshCw size={10} className="animate-spin" /> : <ChevronRight size={10} />}
              </div>
            ) : isPatient ? (
              <button
                onClick={() => (window as any).navigateTo?.('farmacie')}
                className={`mt-3 inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg border transition-all active:scale-95 ${settings.isDarkMode ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' : 'bg-amber-50 border-amber-200 text-amber-600'}`}
              >
                <ShoppingBag size={14} />
                <span className="text-[9px] font-black uppercase tracking-wider">Connetti Hub</span>
                <ChevronRight size={10} />
              </button>
            ) : null}
          </div>
        </div>
        
        <div className="flex items-center space-x-3">
          {requests.length > 0 && (
            <button onClick={() => setShowNotifs(true)} className="relative p-3 bg-amber-500 text-white rounded-md shadow-xl">
              <Bell size={20} />
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-600 rounded-full text-[9px] flex items-center justify-center font-black border-2 border-white dark:border-slate-900">{requests.length}</span>
            </button>
          )}
        </div>
      </header>

      {/* Loyalty Members Card */}
      {currentUser?.loyaltyCardNumber && (
        <section className="relative overflow-hidden group animate-in zoom-in duration-500">
          <div className={`p-6 rounded-[2rem] border shadow-2xl relative z-10 overflow-hidden ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-500/20' : 'bg-emerald-500 text-white border-emerald-400'}`}>
            {/* Card Background Patterns */}
            <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform duration-700">
              <ShoppingBag size={120} strokeWidth={1} />
            </div>
            <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
            
            <div className="relative space-y-8">
              <div className="flex justify-between items-start">
                <div className="flex items-center space-x-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${settings.isDarkMode ? 'bg-emerald-500 text-white' : 'bg-white text-emerald-500 shadow-lg'}`}>
                    <BadgeCheck size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black tracking-tighter leading-none">Members Card</h3>
                    <p className={`text-[9px] font-black uppercase tracking-widest mt-1 ${settings.isDarkMode ? 'text-emerald-500' : 'text-white/70'}`}>Loyalty & Discounts</p>
                  </div>
                </div>
                <ShoppingBag size={24} className="opacity-40" />
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <p className={`text-[8px] font-black uppercase tracking-widest ${settings.isDarkMode ? 'text-emerald-500/50' : 'text-white/50'}`}>Titolare</p>
                  <p className="text-xl font-bold tracking-tight uppercase">{currentUser.name}</p>
                </div>
                
                <div className={`p-4 rounded-xl border-2 flex items-center justify-between font-mono ${settings.isDarkMode ? 'bg-emerald-950/40 border-emerald-500/20' : 'bg-white/10 border-white/20'}`}>
                  <div>
                    <p className={`text-[7px] font-black uppercase tracking-widest mb-1 ${settings.isDarkMode ? 'text-emerald-500/50' : 'text-white/50'}`}>ID Membro</p>
                    <p className="text-lg font-black tracking-[0.2em]">{currentUser.loyaltyCardNumber}</p>
                  </div>
                  <Check size={20} className="text-emerald-300" strokeWidth={3} />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                  <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">{linkedPharmacy?.name || 'Pharmavia Network'}</span>
                </div>
                <span className="text-[9px] font-black uppercase tracking-widest bg-white/20 px-3 py-1.5 rounded-full">Sconto 10% Attivo</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Caregiver Add Patient Section */}
      {isCaregiver && (
        <section className={`p-6 rounded-2xl border ${rowBg} shadow-xl space-y-6 animate-in slide-in-from-top duration-500`}>
           <div>
              <h4 className={`font-black text-xl leading-none ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{settings.language === 'IT' ? 'Collega Paziente' : 'Link Patient'}</h4>
              <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mt-1">{settings.language === 'IT' ? 'Aggiungi un nuovo assistito' : 'Add a new assisted user'}</p>
           </div>

           <div className="space-y-4">
              <div className="relative group">
                 <Key className="absolute left-5 top-1/2 -translate-y-1/2 text-emerald-500/40 group-focus-within:text-emerald-500 transition-colors" size={18} />
                 <input 
                    placeholder="Codice PV-XXXXXX" 
                    value={pairingCode}
                    onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                    className={`w-full p-5 pl-14 rounded-xl border-2 font-black text-lg outline-none focus:border-emerald-500 transition-all shadow-inner placeholder:text-white/10 ${settings.isDarkMode ? 'border-emerald-900/30 bg-emerald-950/20 text-white' : 'border-slate-200 bg-slate-50 text-slate-900'}`}
                 />
              </div>
              {linkError && <p className="text-[10px] font-black text-red-500 uppercase px-2">{linkError}</p>}
              {linkSuccess && <p className="text-[10px] font-black text-emerald-500 uppercase px-2">Richiesta inviata con successo!</p>}
              
              <button 
                onClick={handleLinkPatient}
                disabled={!pairingCode || isLinking}
                className="w-full py-5 bg-emerald-500 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center space-x-3 active:scale-95 disabled:opacity-30 transition-all"
              >
                {isLinking ? <Loader2 className="animate-spin" size={18} /> : <LinkIcon size={18} />}
                <span>{settings.language === 'IT' ? 'Link Assistito' : 'Link Assisted'}</span>
              </button>
           </div>
        </section>
      )}

      {isPatient && (
        <section className={`p-6 rounded-2xl border ${rowBg} shadow-xl space-y-6`}>
           <div className="flex justify-between items-center">
              <div>
                 <h4 className={`font-black text-xl leading-none ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{settings.language === 'IT' ? 'Caregiver & Accesso' : 'Caregivers & Access'}</h4>
                 <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mt-1">{settings.language === 'IT' ? 'Gestione Network Assistenza' : 'Manage Assistance Network'}</p>
              </div>
              {/* When subscription is active/cancelling, show a direct Gestisci button */}
              {hasActiveSub && (
                <button
                  onClick={() => setShowSubscriptionModal(true)}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border text-[9px] font-black uppercase tracking-wider transition-all active:scale-95 ${
                    currentUser?.subscriptionStatus === 'cancelling'
                      ? 'border-amber-500/30 text-amber-500 bg-amber-500/5'
                      : settings.isDarkMode ? 'border-emerald-500/20 text-emerald-500 bg-emerald-500/5' : 'border-emerald-200 text-emerald-600 bg-emerald-50'
                  }`}
                >
                  <BadgeCheck size={12} />
                  <span>Gestisci</span>
                </button>
              )}
           </div>

           {!hasActiveSub ? (
              <div className="p-6 bg-amber-500/10 border-2 border-amber-500/30 rounded-xl space-y-4 animate-in zoom-in duration-300">
                 <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 bg-amber-500 text-white rounded-lg flex items-center justify-center shadow-lg"><Euro size={24} strokeWidth={3} /></div>
                    <div className="flex-1">
                       <h4 className="font-black text-amber-500 leading-none">{settings.language === 'IT' ? 'Attiva Caregiver Link' : 'Activate Caregiver Link'}</h4>
                       <p className="text-[9px] font-bold uppercase opacity-60 mt-1">1.99€/mese per il controllo remoto</p>
                    </div>
                 </div>
                 <button onClick={() => setShowSubscriptionModal(true)} className="w-full py-4 bg-amber-500 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-xl active:scale-95 transition-all">Sottoscrivi ora</button>
                 {/* Verification fallback for users who paid but haven't seen the code yet */}
                 <button
                   onClick={async () => {
                     setIsSubscribing(true);
                     try {
                       const { data, error } = await (await import('../supabaseClient')).supabase.functions.invoke('sync-subscription', { body: {} });
                       if (!error && (data?.activated || data?.already_active)) {
                         await usePharmaviaStore.getState().fetchInitialData(true);
                         setToast('Abbonamento verificato e attivato! Controlla il tuo codice PV.', 'success');
                       } else if (!error && data?.deactivated) {
                         await usePharmaviaStore.getState().fetchInitialData(true);
                         setToast('Nessun abbonamento attivo in Stripe. Abbonamento disattivato.', 'info');
                       } else {
                         setToast('Nessun abbonamento attivo trovato in Stripe. Completa prima il pagamento.', 'error');
                       }
                     } catch { setToast('Errore verifica. Riprova.', 'error'); }
                     setIsSubscribing(false);
                   }}
                   disabled={isSubscribing}
                   className={`w-full py-3 rounded-xl font-black text-[10px] uppercase tracking-widest border transition-all active:scale-95 flex items-center justify-center gap-2 ${settings.isDarkMode ? 'border-amber-500/20 text-amber-400' : 'border-amber-200 text-amber-600'}`}
                 >
                   {isSubscribing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                   Già pagato? Verifica abbonamento
                 </button>
              </div>
           ) : (
              <div className="space-y-6">
                {!currentUser?.patientCode ? (
                  <button 
                    onClick={handleGenerateCode} 
                    disabled={isInitialDataLoading} 
                    className="w-full py-5 bg-emerald-500 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center space-x-3 active:scale-95 transition-all disabled:opacity-30"
                  >
                     {isInitialDataLoading ? <Loader2 className="animate-spin" /> : <RefreshCw size={18} />}
                     <span>Genera Codice Paziente</span>
                  </button>
                ) : (
                  <div className={`p-5 rounded-xl border-2 flex items-center justify-between group ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/30' : 'bg-slate-50 border-slate-200'}`}>
                     <div className="flex items-center space-x-3">
                        <Key size={18} className="text-emerald-500" />
                        <div>
                           <p className="text-[8px] font-black uppercase text-emerald-500/50">Il tuo codice PV</p>
                           <p className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{currentUser.patientCode}</p>
                        </div>
                     </div>
                     <button onClick={handleCopyCode} className={`p-3.5 rounded-lg transition-all ${copySuccess ? 'bg-emerald-500 text-white' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        {copySuccess ? <Check size={20} /> : <Copy size={20} />}
                     </button>
                  </div>
                )}

                {/* Integrated Caregiver List */}
                <div className="space-y-3">
                   <h5 className={`text-[10px] font-black uppercase tracking-[0.2em] opacity-40 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>I tuoi Caregiver</h5>
                   {connections.filter(c => c.patientId === currentUser?.id).map(conn => (
                     <div key={conn.caregiverId} className={`p-4 rounded-xl border flex items-center justify-between group ${settings.isDarkMode ? 'bg-white/5 border-white/5' : 'bg-white border-slate-100'}`}>
                        <div className="flex items-center space-x-4">
                           <div className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-black text-sm">{conn.caregiverName.charAt(0)}</div>
                           <div>
                              <p className={`font-black text-sm leading-none ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{conn.caregiverName}</p>
                              <div className="flex items-center space-x-2 mt-1.5">
                                 {conn.permissions.view && <Activity size={10} className="text-emerald-500" />}
                                 {conn.permissions.confirm && <Check size={10} className="text-blue-500" />}
                                 {conn.permissions.edit && <Edit3 size={10} className="text-amber-500" />}
                              </div>
                           </div>
                        </div>
                        <div className="flex items-center space-x-2">
                           <button 
                             onClick={() => setManagingCaregiverId(conn.caregiverId)} 
                             disabled={isInitialDataLoading}
                             className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-lg hover:bg-emerald-500 hover:text-white transition-all disabled:opacity-30"
                           >
                              <Settings2 size={14} />
                           </button>
                           <button 
                             onClick={() => handleDeleteConnection(conn.caregiverId)} 
                             disabled={isInitialDataLoading}
                             className="p-2.5 bg-rose-500/10 text-rose-500 rounded-lg hover:bg-rose-500 hover:text-white transition-all disabled:opacity-30"
                           >
                              <ShieldX size={14} />
                           </button>
                        </div>
                     </div>
                   ))}
                   {connections.filter(c => c.patientId === currentUser?.id).length === 0 && (
                     <p className="text-[9px] font-bold opacity-30 text-center uppercase tracking-widest py-4">Nessun caregiver collegato</p>
                   )}
                </div>
              </div>
           )}
        </section>
      )}

      {isPatient && (
        <section className={`p-6 rounded-2xl border ${rowBg} shadow-xl space-y-4 border-red-500/20 bg-red-500/5`}>
           <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-red-600 text-white rounded-xl flex items-center justify-center shadow-lg shadow-red-600/20">
                 <ShieldAlert size={24} strokeWidth={3} />
              </div>
              <div>
                 <h4 className={`font-black text-xl leading-none ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>S.O.S. Emergenza</h4>
                 <p className="text-[10px] font-black uppercase text-red-500 tracking-widest mt-1">Invia allerta immediata</p>
              </div>
           </div>
           <button
             id="sos-button"
             onPointerDown={startSOSHold}
             onPointerUp={stopSOSHold}
             onPointerCancel={stopSOSHold}
             onPointerLeave={stopSOSHold}
             className="w-full py-5 bg-red-600 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-xl transition-all flex items-center justify-center space-x-3 relative overflow-hidden select-none"
             style={{ userSelect: 'none' }}
           >
             {/* Fills left-to-right over the 2-second hold */}
             <div
               className="absolute inset-0 bg-white/25 origin-left"
               style={{ transform: `scaleX(${sosProgress / 100})`, transition: sosProgress === 0 ? 'none' : 'transform 0.1s linear' }}
             />
             <ShieldAlert size={18} className="relative z-10" />
             <span className="relative z-10">
               {sosProgress > 0 ? `Rilascia per annullare • ${Math.round(sosProgress)}%` : 'Tieni premuto 2s per SOS'}
             </span>
           </button>
        </section>
      )}

      {currentUser?.role !== UserRole.SUPER_ADMIN && (
        <section className={`rounded-2xl border overflow-hidden ${rowBg} shadow-xl`}>
          <button
            onClick={() => {
              setPersonalDataForm({
                name: currentUser?.name || '',
                phone: currentUser?.phone || '',
                email: currentUser?.email || '',
                deliveryAddress: currentUser?.deliveryAddress || '',
                taxCode: currentUser?.taxCode || '',
              });
              setEmailChangeMsg(null);
              setEditingPersonalData(v => !v);
            }}
            className={`w-full px-6 py-4 flex items-center justify-between border-b ${settings.isDarkMode ? 'border-emerald-950 bg-emerald-950/10' : 'border-slate-100 bg-slate-50'}`}
          >
            <h4 className={`text-[10px] font-black uppercase tracking-[0.2em] opacity-60 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Dati Personali</h4>
            <ChevronRight size={14} className={`transition-transform ${editingPersonalData ? 'rotate-90' : ''} opacity-40`} />
          </button>
          {editingPersonalData && (
            <div className="p-5 space-y-4 animate-in slide-in-from-top duration-200">
              {/* Name */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-black uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Nome e Cognome</label>
                <input
                  type="text"
                  placeholder="Il tuo nome"
                  value={personalDataForm.name}
                  onChange={e => setPersonalDataForm(f => ({ ...f, name: e.target.value }))}
                  className={`w-full p-3.5 rounded-xl border outline-none focus:border-emerald-500 font-semibold transition-all text-sm ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
                />
              </div>
              {/* Phone */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-black uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Telefono</label>
                <input
                  type="tel"
                  placeholder="+39 xxx xxx xxxx"
                  value={personalDataForm.phone}
                  onChange={e => setPersonalDataForm(f => ({ ...f, phone: e.target.value }))}
                  className={`w-full p-3.5 rounded-xl border outline-none focus:border-emerald-500 font-semibold transition-all text-sm ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
                />
              </div>
              {/* Codice Fiscale */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-black uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Codice Fiscale</label>
                <input
                  type="text"
                  placeholder="RSSMRA80A01H501U"
                  maxLength={16}
                  value={personalDataForm.taxCode}
                  onChange={e => setPersonalDataForm(f => ({ ...f, taxCode: e.target.value.toUpperCase() }))}
                  className={`w-full p-3.5 rounded-xl border outline-none focus:border-emerald-500 font-semibold transition-all text-sm tracking-widest font-mono ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
                />
                {/* Live birthdate preview */}
                {personalDataForm.taxCode.length === 16 ? (() => {
                  const dob = extractBirthDateFromCF(personalDataForm.taxCode);
                  if (dob) {
                    const age = differenceInYears(new Date(), dob);
                    return (
                      <p className="text-[10px] font-black text-emerald-500 px-1">
                        Data di nascita rilevata: {format(dob, 'dd/MM/yyyy')} &nbsp;&middot;&nbsp; {age} anni
                      </p>
                    );
                  }
                  return <p className="text-[10px] font-black text-rose-500 px-1">Codice fiscale non riconosciuto</p>;
                })() : (
                  <p className={`text-[9px] font-medium px-1 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                    La data di nascita viene calcolata automaticamente dal codice fiscale
                  </p>
                )}
              </div>
              {/* Email change */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-black uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Email</label>
                <input
                  type="email"
                  placeholder="nuova@email.com"
                  value={personalDataForm.email}
                  onChange={e => { setPersonalDataForm(f => ({ ...f, email: e.target.value })); setEmailChangeMsg(null); }}
                  className={`w-full p-3.5 rounded-xl border outline-none focus:border-emerald-500 font-semibold transition-all text-sm ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
                />
                <p className={`text-[9px] font-medium px-1 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  Cambio email richiede conferma al nuovo indirizzo
                </p>
                {emailChangeMsg && <p className="text-[9px] font-black text-emerald-500 px-1">{emailChangeMsg}</p>}
              </div>
              {/* Delivery address — only for hub patients */}
              {currentUser?.role === UserRole.HUB_PATIENT && (
                <div className="space-y-1.5">
                  <label className={`text-[10px] font-black uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Indirizzo di Consegna</label>
                  <input
                    type="text"
                    placeholder="Via, Numero, Città, CAP"
                    value={personalDataForm.deliveryAddress}
                    onChange={e => setPersonalDataForm(f => ({ ...f, deliveryAddress: e.target.value }))}
                    className={`w-full p-3.5 rounded-xl border outline-none focus:border-emerald-500 font-semibold transition-all text-sm ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}
                  />
                  <p className={`text-[10px] font-medium px-1 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Usato automaticamente nelle richieste di consegna</p>
                </div>
              )}
              <button
                onClick={async () => {
                  setIsSavingPersonalData(true);
                  // Save name/phone/address
                  const res = await updateMyProfile({
                    name: personalDataForm.name,
                    phone: personalDataForm.phone,
                    deliveryAddress: personalDataForm.deliveryAddress,
                    taxCode: personalDataForm.taxCode,
                  });
                  // Change email if it changed
                  const emailChanged = personalDataForm.email && personalDataForm.email !== currentUser?.email;
                  if (emailChanged && res.success) {
                    const { error: emailErr } = await (await import('../supabaseClient')).getSupabase().auth.updateUser({ email: personalDataForm.email });
                    if (emailErr) { setIsSavingPersonalData(false); setToast(emailErr.message, 'error'); return; }
                    setEmailChangeMsg('Email di conferma inviata a ' + personalDataForm.email);
                  }
                  setIsSavingPersonalData(false);
                  if (res.success) { if (!emailChanged) setEditingPersonalData(false); setToast('Dati aggiornati ✅', 'success'); }
                  else setToast(res.error || 'Errore', 'error');
                }}
                disabled={isSavingPersonalData}
                className="w-full py-3 bg-emerald-500 text-white rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center justify-center space-x-2 disabled:opacity-50 active:scale-95 transition-all"
              >
                {isSavingPersonalData ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                <span>Salva Modifiche</span>
              </button>
            </div>
          )}
        </section>
      )}

      <section className={`rounded-2xl border overflow-hidden ${rowBg} shadow-xl`}>
        <div className={`px-6 py-4 border-b ${settings.isDarkMode ? 'border-emerald-950 bg-emerald-950/10' : 'border-slate-100 bg-slate-50'}`}>
           <h4 className={`text-[10px] font-black uppercase tracking-[0.2em] opacity-60 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Impostazioni & Accessibilità</h4>
        </div>
        
        <SettingRow icon={SunMoon} label={settings.language === 'IT' ? 'Modalità Scura' : 'Dark Mode'} value={settings.isDarkMode} onClick={toggleTheme} isDarkMode={settings.isDarkMode} />
        <SettingRow icon={Languages} label={settings.language === 'IT' ? 'Lingua: Italiano' : 'Language: English'} value={settings.language === 'EN'} onClick={() => updateSettings({ language: settings.language === 'IT' ? 'EN' : 'IT' })} isDarkMode={settings.isDarkMode} />
        <SettingRow
          icon={Bell}
          label={settings.language === 'IT' ? 'Notifiche Push' : 'Push Notifications'}
          value={pushGranted}
          isDarkMode={settings.isDarkMode}
          onClick={async () => {
            if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
              setToast(
                settings.language === 'IT'
                  ? 'Notifiche bloccate. Abilitale nelle impostazioni del browser.'
                  : 'Notifications blocked. Enable them in browser settings.',
                'error'
              );
              return;
            }
            const result = await subscribeToPush();
            if (result.saved) {
              setPushGranted(true);
              setToast(
                settings.language === 'IT' ? 'Notifiche push attive su questo dispositivo! ✅' : 'Push notifications enabled on this device! ✅',
                'success'
              );
            } else if (result.reason?.startsWith('permission_')) {
              setPushGranted(false);
              setToast(
                settings.language === 'IT'
                  ? 'Autorizzazione negata. Controlla le impostazioni del browser.'
                  : 'Permission denied. Check your browser settings.',
                'error'
              );
            } else if (result.reason === 'not_logged_in' || result.reason === 'no_push_api' || result.reason === 'no_notification_api') {
              // silently ignore — not actionable by the user
            } else {
              setToast(
                settings.language === 'IT'
                  ? `Errore registrazione notifiche: ${result.reason}`
                  : `Notification registration error: ${result.reason}`,
                'error'
              );
            }
          }}
        />
        {currentUser?.pharmacyId && (
          <SettingRow
            icon={Bell}
            label={settings.language === 'IT' ? 'Notifiche Post Hub' : 'Hub Post Notifications'}
            value={currentUser?.notifyHubPosts !== false}
            isDarkMode={settings.isDarkMode}
            onClick={async () => {
              const current = currentUser?.notifyHubPosts !== false;
              await updateMyProfile({ notifyHubPosts: !current });
              setToast(
                !current
                  ? (settings.language === 'IT' ? 'Notifiche post hub attivate ✅' : 'Hub post notifications enabled ✅')
                  : (settings.language === 'IT' ? 'Notifiche post hub disattivate' : 'Hub post notifications disabled'),
                !current ? 'success' : 'info'
              );
            }}
          />
        )}
      </section>

      <section className={`rounded-2xl border overflow-hidden ${rowBg} shadow-xl`}>
        <div className={`px-6 py-4 border-b ${settings.isDarkMode ? 'border-emerald-950 bg-emerald-950/10' : 'border-slate-100 bg-slate-50'}`}>
           <h4 className={`text-[10px] font-black uppercase tracking-[0.2em] opacity-60 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Supporto & Legale</h4>
        </div>
        
        <SettingRow icon={HelpCircle} label="Supporto & FAQ" onClick={() => (window as any).navigateTo('support')} isDarkMode={settings.isDarkMode} isLink />
        <SettingRow icon={ShieldCheck} label="Informativa Privacy" onClick={() => (window as any).navigateTo('legal', 'privacy')} isDarkMode={settings.isDarkMode} isLink />
        <SettingRow icon={Scale} label="Termini e Condizioni" onClick={() => (window as any).navigateTo('legal', 'terms')} isDarkMode={settings.isDarkMode} isLink />
        <SettingRow icon={FileText} label="Impressum / Note Legali" onClick={() => (window as any).navigateTo('legal', 'impressum')} isDarkMode={settings.isDarkMode} isLink />
        <SettingRow icon={FileText} label="Cookie e Tecnologie" onClick={() => (window as any).navigateTo('legal', 'cookiePolicy')} isDarkMode={settings.isDarkMode} isLink />
        <SettingRow icon={ShieldCheck} label="I Miei Dati & Diritti GDPR" onClick={() => (window as any).navigateTo('legal', 'accountDeletion')} isDarkMode={settings.isDarkMode} isLink />
        <SettingRow
          icon={Activity}
          label="Esporta i Miei Dati (Art. 20 GDPR)"
          onClick={async () => {
            try {
              await exportUserData();
              setToast('Export completato! Controlla i download.', 'success');
            } catch {
              setToast('Errore durante l\'export. Riprova.', 'error');
            }
          }}
          isDarkMode={settings.isDarkMode}
          isLink
        />
        <SettingRow icon={Info} label="Su di noi" onClick={() => (window as any).navigateTo('about')} isDarkMode={settings.isDarkMode} isLink />
      </section>

      <div className="space-y-4">
        <button onClick={logout} className={`w-full py-6 rounded-xl font-black flex items-center justify-center space-x-3 border uppercase transition-colors shadow-xl active:scale-95 ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/20 text-emerald-500' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
          <LogOut size={22} />
          <span>{settings.language === 'IT' ? 'Disconnetti' : 'Logout'}</span>
        </button>

        <button 
          onClick={() => setConfirmingDelete(true)}
          className={`w-full py-4 text-[9px] font-black uppercase tracking-widest opacity-30 hover:opacity-100 transition-opacity ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}
        >
          Richiedi cancellazione account e dati
        </button>

        {/* Footer Links */}
        <div className="pt-12 pb-12 border-t border-slate-100 dark:border-slate-800 text-center space-y-6">
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-3">
            <button onClick={() => (window as any).navigateTo('legal', 'privacy')} className={`text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Privacy</button>
            <button onClick={() => (window as any).navigateTo('legal', 'terms')} className={`text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Termini</button>
            <button onClick={() => (window as any).navigateTo('legal', 'impressum')} className={`text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Impressum</button>
            <button onClick={() => (window as any).navigateTo('legal', 'cookiePolicy')} className={`text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Cookie</button>
            <button onClick={() => (window as any).navigateTo('about')} className={`text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>About</button>
            <button onClick={() => (window as any).navigateTo('support')} className={`text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Supporto</button>
          </div>
          
          <div className="space-y-1">
            <p className={`text-[9px] font-black uppercase tracking-widest opacity-30 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              © 2026 PharmaVia — Enisa Abazaj — P.IVA IT02695860391
            </p>
            <p className={`text-[8px] font-bold opacity-20 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              Versione 1.0.0 • Ravenna, Italia
            </p>
          </div>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      {confirmingDelete && (
        <div className="fixed inset-0 z-[400] bg-black/90 flex items-center justify-center p-6 backdrop-blur-md">
           <div className={`w-full max-w-sm rounded-3xl border-2 p-10 space-y-8 animate-in zoom-in duration-300 relative overflow-hidden shadow-2xl ${settings.isDarkMode ? 'bg-slate-950 border-rose-500/30' : 'bg-white border-rose-100'}`}>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-rose-500 opacity-60" />
              
              <div className="text-center space-y-6">
                 <div className="w-20 h-20 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/20">
                    <ShieldAlert size={40} strokeWidth={3} />
                 </div>
                 <div className="space-y-3">
                    <h3 className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Cancellazione Account</h3>
                    <p className={`text-[11px] font-bold leading-relaxed px-4 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                       Questa operazione è <span className="text-rose-500 font-black">irreversibile</span>. 
                       Tutti i tuoi dati (terapie, storico, collegamenti) verranno eliminati definitivamente.
                    </p>
                 </div>
              </div>
 
              <div className="space-y-4">
                 <button 
                   onClick={handleDeleteAccount}
                   disabled={isDeleting}
                   className="w-full py-5 bg-rose-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center space-x-3 active:scale-95 disabled:opacity-30 transition-all"
                 >
                    {isDeleting ? <Loader2 className="animate-spin" size={20} /> : <UserMinus size={20} />}
                    <span>Elimina Definitivamente</span>
                 </button>
                 <button 
                   onClick={() => setConfirmingDelete(false)}
                   className={`w-full py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all border ${settings.isDarkMode ? 'bg-white/5 text-white/30 border-white/5' : 'bg-slate-100 text-slate-400 border-slate-200'}`}
                 >
                    Annulla
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Subscription & Caregiver Modal */}
      {showSubscriptionModal && (
        <div className="fixed inset-0 z-[300] bg-black/95 flex items-center justify-center p-6 backdrop-blur-xl">
           <div className={`w-full max-w-sm rounded-md border-2 p-10 space-y-8 animate-in zoom-in duration-300 relative overflow-hidden ${settings.isDarkMode ? 'bg-[#041a11] border-emerald-500/20' : 'bg-white border-slate-200'}`}>
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-20" />
              
              <button onClick={() => setShowSubscriptionModal(false)} className={`absolute top-8 right-8 p-2 transition-colors ${settings.isDarkMode ? 'text-white/20 hover:text-white' : 'text-slate-300 hover:text-slate-500'}`}><X size={24}/></button>

              {!hasActiveSub ? (
                <div className="space-y-8">
                   <div className="space-y-4 text-center">
                      <div className="w-20 h-20 bg-emerald-500 rounded-md flex items-center justify-center text-white mx-auto shadow-2xl shadow-emerald-500/20">
                         <Users size={40} strokeWidth={3} />
                      </div>
                      <div className="space-y-2">
                         <h3 className={`text-3xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Caregiver Link</h3>
                         <p className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.3em]">Hub di Assistenza Remota</p>
                      </div>
                   </div>

                   <div className="space-y-4">
                      <div className={`p-5 rounded-md border space-y-3 ${settings.isDarkMode ? 'bg-white/5 border-white/5' : 'bg-slate-50 border-slate-100'}`}>
                         {[
                           'Il caregiver vede terapia e aderenza in tempo reale.',
                           'Riceve notifiche automatiche per dosi mancate.',
                           'Può aiutare a gestire il calendario delle medicine.',
                         ].map((text, i) => (
                           <div key={i} className={`flex items-start space-x-3 ${settings.isDarkMode ? 'text-white/70' : 'text-slate-600'}`}>
                             <CheckCircle2 size={15} className="text-emerald-500 mt-0.5 shrink-0" />
                             <span className="text-[10px] font-bold">{text}</span>
                           </div>
                         ))}
                      </div>

                      {/* Plan selection */}
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          onClick={() => setSelectedPlan('monthly')}
                          className={`p-4 rounded-2xl border-2 text-left space-y-1 transition-all ${selectedPlan === 'monthly' ? 'border-emerald-500 bg-emerald-500/10' : settings.isDarkMode ? 'border-white/10' : 'border-slate-200'}`}
                        >
                          <p className="text-[9px] font-black uppercase text-emerald-500 tracking-widest">Mensile</p>
                          <p className={`text-2xl font-black ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>1.99€</p>
                          <p className={`text-[8px] font-bold ${settings.isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>al mese</p>
                        </button>
                        <button
                          onClick={() => setSelectedPlan('yearly')}
                          className={`p-4 rounded-2xl border-2 text-left space-y-1 transition-all relative ${selectedPlan === 'yearly' ? 'border-emerald-500 bg-emerald-500/10' : settings.isDarkMode ? 'border-white/10' : 'border-slate-200'}`}
                        >
                          <div className="absolute -top-2.5 right-2 bg-amber-500 text-white text-[7px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider">−17%</div>
                          <p className="text-[9px] font-black uppercase text-emerald-500 tracking-widest">Annuale</p>
                          <p className={`text-2xl font-black ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>19.90€</p>
                          <p className={`text-[8px] font-bold ${settings.isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>1.66€/mese</p>
                        </button>
                      </div>

                      <button 
                        onClick={async () => {
                           setIsSubscribing(true);
                           await subscribe(selectedPlan);
                           setIsSubscribing(false);
                        }}
                        disabled={isSubscribing}
                        className="w-full py-6 bg-emerald-500 text-white rounded-md font-black text-xl shadow-2xl flex items-center justify-center space-x-3 active:scale-95 transition-all disabled:opacity-60"
                      >
                        {isSubscribing ? <Loader2 className="animate-spin" /> : (
                          <span>Attiva • {selectedPlan === 'yearly' ? '19.90€/anno' : '1.99€/mese'}</span>
                        )}
                      </button>
                      <p className={`text-[9px] font-bold text-center uppercase tracking-widest ${settings.isDarkMode ? 'text-white/20' : 'text-slate-400'}`}>Puoi annullare in qualsiasi momento</p>
                   </div>
                </div>
              ) : (
                <div className="space-y-6 max-h-[80vh] overflow-y-auto no-scrollbar">
                   <div className="space-y-4 text-center">
                      <div className={`w-20 h-20 border-2 rounded-md flex items-center justify-center mx-auto shadow-2xl ${currentUser?.subscriptionStatus === 'cancelling' ? 'bg-amber-500/10 border-amber-500 text-amber-500' : 'bg-emerald-500/10 border-emerald-500 text-emerald-500'}`}>
                         <BadgeCheck size={40} strokeWidth={3} />
                      </div>
                      <div className="space-y-1">
                         <h3 className={`text-3xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                           {currentUser?.subscriptionStatus === 'cancelling' ? 'In Disdetta' : 'Hub Attivo'}
                         </h3>
                         <p className={`text-[10px] font-black uppercase tracking-[0.3em] ${currentUser?.subscriptionStatus === 'cancelling' ? 'text-amber-500' : 'text-emerald-500'}`}>
                           {currentUser?.subscriptionStatus === 'cancelling'
                             ? `Attivo fino al ${currentUser?.subscriptionEndsAt ? new Date(currentUser.subscriptionEndsAt).toLocaleDateString('it-IT') : '--'}`
                             : `Rinnovo: ${currentUser?.subscriptionEndsAt ? new Date(currentUser.subscriptionEndsAt).toLocaleDateString('it-IT') : '--'}`}
                         </p>
                      </div>
                   </div>

                   {/* Patient code */}
                   <div className={`p-6 border-2 rounded-md flex flex-col items-center space-y-4 ${settings.isDarkMode ? 'bg-emerald-950/40 border-emerald-500/30' : 'bg-slate-100 border-slate-200'}`}>
                      <p className={`text-4xl font-black tracking-[0.2em] font-mono ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{currentUser?.patientCode}</p>
                      <button 
                        onClick={handleCopyCode}
                        className="flex items-center space-x-2 text-[10px] font-black uppercase text-emerald-500 tracking-widest bg-emerald-500/10 px-4 py-2 rounded-full"
                      >
                        {copySuccess ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copySuccess ? 'Copiato' : 'Copia Codice'}</span>
                      </button>
                   </div>

                   {/* Connected caregivers */}
                   <div className="space-y-3">
                      <div className="flex items-center justify-between px-1">
                        <h4 className={`text-[10px] font-black uppercase tracking-widest ${settings.isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>Caregiver Collegati</h4>
                        <span className="text-[10px] font-black text-emerald-500">{connections.filter(c => c.patientId === currentUser?.id).length}</span>
                      </div>
                      {connections.filter(c => c.patientId === currentUser?.id).map(conn => (
                        <div key={conn.caregiverId} className={`p-4 rounded-md border flex items-center justify-between ${settings.isDarkMode ? 'bg-white/5 border-white/5' : 'bg-slate-50 border-slate-100'}`}>
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-md bg-emerald-500/20 text-emerald-500 flex items-center justify-center text-[10px] font-black">{conn.caregiverName.charAt(0)}</div>
                            <span className={`text-xs font-bold ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{conn.caregiverName}</span>
                          </div>
                          <button onClick={() => { setShowSubscriptionModal(false); setManagingCaregiverId(conn.caregiverId); }} className="p-2 bg-emerald-500/10 text-emerald-500 rounded-md">
                            <Settings2 size={14} />
                          </button>
                        </div>
                      ))}
                      {connections.filter(c => c.patientId === currentUser?.id).length === 0 && (
                        <div className={`p-5 border-2 border-dashed rounded-2xl text-center ${settings.isDarkMode ? 'border-white/5' : 'border-slate-200'}`}>
                          <p className={`text-[9px] font-bold uppercase tracking-widest ${settings.isDarkMode ? 'text-white/20' : 'text-slate-400'}`}>In attesa di collegamento...</p>
                        </div>
                      )}
                   </div>

                   {/* Subscription management */}
                   {currentUser?.subscriptionStatus === 'cancelling' ? (
                     <div className={`p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 text-center space-y-1`}>
                       <p className="text-[9px] font-black uppercase tracking-widest text-amber-500">Abbonamento in Disdetta</p>
                       <p className={`text-[10px] font-bold ${settings.isDarkMode ? 'text-white/50' : 'text-slate-500'}`}>
                         Non verrà rinnovato. Il codice PV scadrà il {currentUser?.subscriptionEndsAt ? new Date(currentUser.subscriptionEndsAt).toLocaleDateString('it-IT') : '--'}.
                       </p>
                     </div>
                   ) : !confirmingCancel ? (
                     <button
                       onClick={() => setConfirmingCancel(true)}
                       className={`w-full py-3 rounded-xl border font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2 ${settings.isDarkMode ? 'border-rose-500/20 text-rose-500/60 hover:text-rose-500 hover:border-rose-500/40' : 'border-rose-200 text-rose-400 hover:text-rose-500'}`}
                     >
                       <X size={13} />
                       Disdici Abbonamento
                     </button>
                   ) : (
                     <div className="space-y-3">
                       <p className={`text-[10px] font-bold text-center ${settings.isDarkMode ? 'text-white/60' : 'text-slate-500'}`}>
                         L'abbonamento rimarrà attivo fino alla fine del periodo già pagato. Sei sicuro?
                       </p>
                       <div className="grid grid-cols-2 gap-3">
                         <button onClick={() => setConfirmingCancel(false)} className={`py-3 rounded-xl border font-black text-[10px] uppercase tracking-widest ${settings.isDarkMode ? 'border-white/10 text-white/40' : 'border-slate-200 text-slate-400'}`}>
                           Annulla
                         </button>
                         <button onClick={handleCancelSubscription} disabled={isCancelling} className="py-3 bg-rose-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-60">
                           {isCancelling ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
                           Conferma
                         </button>
                       </div>
                     </div>
                   )}

                   <button 
                     onClick={() => { setShowSubscriptionModal(false); setConfirmingCancel(false); }}
                     className={`w-full py-4 rounded-2xl font-black text-xs uppercase tracking-widest border transition-all ${settings.isDarkMode ? 'bg-white/5 text-white/30 border-white/10' : 'bg-slate-100 text-slate-400 border-slate-200'}`}
                   >
                     Chiudi
                   </button>
                </div>
              )}
           </div>
        </div>
      )}

      {/* Permission Management Modal */}
      {managingCaregiverId && (
        <div className="fixed inset-0 z-[300] bg-black/90 flex items-center justify-center p-6 backdrop-blur-xl">
           <div className={`w-full max-w-sm rounded-md border-2 p-8 space-y-8 animate-in zoom-in duration-300 ${settings.isDarkMode ? 'bg-[#041a11] border-emerald-500/20' : 'bg-white border-slate-200'}`}>
              <div className="flex justify-between items-center">
                 <div className="space-y-1">
                    <h3 className={`text-xl font-black ${textPrimary}`}>Permessi Caregiver</h3>
                    <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest">Configura Accesso</p>
                 </div>
                 <button onClick={() => setManagingCaregiverId(null)} className="p-2 text-emerald-500/40"><X size={24}/></button>
              </div>
              
              <div className="space-y-3">
                 {[
                    {
                      key: 'view',
                      icon: '👁',
                      label: 'Monitora',
                      desc: 'Vede terapia, vitali e aderenza in tempo reale. Riceve avvisi per dose mancata e scorta bassa.',
                      also: ['notify'],
                    },
                    {
                      key: 'confirm',
                      icon: '✅',
                      label: 'Conferma Dosi',
                      desc: 'Può segnare i farmaci come presi per conto del paziente.',
                      also: [],
                    },
                    {
                      key: 'edit',
                      icon: '💊',
                      label: 'Gestione Terapia',
                      desc: 'Può aggiungere, modificare e rimuovere farmaci e orari di assunzione.',
                      also: ['canAdd'],
                    },
                    {
                      key: 'manageRefills',
                      icon: '🛒',
                      label: 'Ordini & Refill',
                      desc: 'Può richiedere il rifornimento dei farmaci alla farmacia partner e gestire le consegne.',
                      also: [],
                    },
                 ].map((perm) => {
                    const conn = connections.find(c => c.caregiverId === managingCaregiverId);
                    const val = conn?.permissions[perm.key as keyof typeof conn.permissions];
                    
                    return (
                       <button 
                          key={perm.key} 
                          disabled={isInitialDataLoading}
                          onClick={() => {
                             if (conn) {
                                const newPerms = { ...conn.permissions, [perm.key]: !val };
                                // Sync linked permissions
                                perm.also.forEach(k => { (newPerms as any)[k] = !val; });
                                handleUpdatePermissions(managingCaregiverId, newPerms);
                             }
                          }}
                          className={`w-full p-4 rounded-xl border flex items-center gap-3 transition-all text-left disabled:opacity-50 ${val ? 'bg-emerald-500 text-white border-emerald-400 shadow-md' : settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/20 text-white/50' : 'bg-slate-50 border-slate-200 text-slate-500'}`}
                       >
                          <span className="text-lg shrink-0">{perm.icon}</span>
                          <div className="flex-1 space-y-0.5">
                             <span className="text-[11px] font-black uppercase tracking-wider block">{perm.label}</span>
                             <p className={`text-[8px] font-medium leading-tight ${val ? 'text-white/70' : settings.isDarkMode ? 'text-white/30' : 'text-slate-400'}`}>{perm.desc}</p>
                          </div>
                          <div className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${val ? 'bg-white border-white' : 'border-current opacity-20'}`}>
                             {val && <Check size={11} className="text-emerald-500" strokeWidth={4} />}
                          </div>
                       </button>
                    );
                 })}
              </div>
              
              <div className="space-y-4">
                 <button 
                   onClick={() => setManagingCaregiverId(null)} 
                   disabled={isInitialDataLoading}
                   className="w-full py-5 bg-emerald-500 text-white rounded-md font-black text-xs uppercase tracking-widest shadow-xl active:scale-95 transition-all disabled:opacity-30"
                 >
                   Chiudi
                 </button>
                 <button 
                   onClick={() => handleDeleteConnection(managingCaregiverId)}
                   disabled={isInitialDataLoading}
                   className="w-full py-4 text-red-500/40 hover:text-red-500 font-black text-[10px] uppercase tracking-widest transition-colors disabled:opacity-30"
                 >
                   Rimuovi Caregiver
                 </button>
              </div>
           </div>
        </div>
      )}

      {confirmingDisconnect && (
        <div className="fixed inset-0 z-[400] bg-brand-dark/60 flex items-center justify-center p-6 backdrop-blur-md">
           <div className={`w-full max-w-sm rounded-[3rem] border-2 p-10 space-y-8 animate-in zoom-in duration-300 relative overflow-hidden shadow-[0_0_50px_rgba(16,185,129,0.1)] ${settings.isDarkMode ? 'bg-[#041a11] border-emerald-500/30' : 'bg-white border-emerald-200'}`}>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-60" />
              
              <div className="text-center space-y-6">
                 <div className="w-24 h-24 bg-emerald-500/10 text-emerald-500 rounded-[2.5rem] flex items-center justify-center mx-auto border border-emerald-500/20 shadow-inner">
                    <ShoppingBag size={48} strokeWidth={2} className="drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                 </div>
                 <div className="space-y-3">
                    <h3 className={`text-3xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Hub Collegato</h3>
                    <p className={`text-[11px] font-black uppercase tracking-[0.2em] leading-relaxed px-4 ${settings.isDarkMode ? 'text-white/40' : 'text-slate-500'}`}>
                       Sei collegato a <span className="text-emerald-500 font-black">{linkedPharmacy?.name}</span>. 
                       Vuoi disconnetterti? L&apos;operazione è immediata.
                    </p>
                 </div>
              </div>

              <div className="space-y-4">
                 <button 
                   onClick={handleDisconnectRequest}
                   disabled={isUnlinking}
                   className="w-full py-6 bg-red-500 text-white rounded-[2rem] font-black text-xs uppercase tracking-[0.2em] shadow-2xl flex items-center justify-center space-x-3 active:scale-95 hover:bg-red-600 transition-all group"
                 >
                    {isUnlinking ? <Loader2 className="animate-spin" size={20} /> : <UserMinus size={20} strokeWidth={3} className="group-hover:scale-110 transition-transform duration-300" />}
                    <span>Scollega Hub</span>
                 </button>
                 <button 
                   onClick={() => setConfirmingDisconnect(false)}
                   className={`w-full py-5 rounded-[2rem] font-black text-[10px] uppercase tracking-[0.3em] transition-all border ${settings.isDarkMode ? 'bg-white/5 text-white/30 border-white/5 hover:text-white hover:bg-white/10' : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200'}`}
                 >
                    Mantieni Collegamento
                 </button>
              </div>
           </div>
        </div>
      )}

      {showNotifs && <PatientNotifs onClose={() => setShowNotifs(false)} />}

      {/* Remove Caregiver Confirmation Modal */}
      {caregiverToRemove && (
        <div className="fixed inset-0 z-[400] bg-black/90 flex items-center justify-center p-6 backdrop-blur-md">
           <div className={`w-full max-w-sm rounded-3xl border-2 p-10 space-y-8 animate-in zoom-in duration-300 relative overflow-hidden shadow-2xl ${settings.isDarkMode ? 'bg-slate-950 border-rose-500/30' : 'bg-white border-rose-100'}`}>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-rose-500 opacity-60" />
              
              <div className="text-center space-y-6">
                 <div className="w-20 h-20 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/20">
                    <ShieldX size={40} strokeWidth={3} />
                 </div>
                 <div className="space-y-3">
                    <h3 className={`text-2xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Rimuovi Caregiver</h3>
                    <p className={`text-[11px] font-bold leading-relaxed px-4 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                       Sei sicuro di voler rimuovere questo caregiver? Non potrà più accedere ai tuoi dati o aiutarti con la terapia.
                    </p>
                 </div>
              </div>
 
              <div className="space-y-4">
                 <button 
                   onClick={confirmRemoveCaregiver}
                   className="w-full py-5 bg-rose-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center space-x-3 active:scale-95 transition-all"
                 >
                    <ShieldX size={20} />
                    <span>Rimuovi Caregiver</span>
                 </button>
                 <button 
                   onClick={() => setCaregiverToRemove(null)}
                   className={`w-full py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all border ${settings.isDarkMode ? 'bg-white/5 text-white/30 border-white/5' : 'bg-slate-100 text-slate-400 border-slate-200'}`}
                 >
                    Annulla
                 </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

const SettingRow = ({ icon: Icon, label, value, onClick, isDarkMode, isLink }: any) => (
  <button onClick={onClick} className={`w-full p-6 flex items-center justify-between border-b last:border-0 transition-all ${isDarkMode ? 'border-emerald-950 hover:bg-emerald-950/20' : 'border-slate-100 hover:bg-white'}`}>
    <div className="flex items-center space-x-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${isDarkMode ? 'bg-emerald-950 text-emerald-500' : 'bg-white shadow-sm text-slate-400'}`}><Icon size={24} /></div>
      <span className={`font-bold text-sm ${isDarkMode ? 'text-white' : 'text-slate-700'}`}>{label}</span>
    </div>
    {isLink ? (
      <ChevronRight size={18} className="text-slate-300" />
    ) : (
      <div className={`w-12 h-6 rounded-sm p-1 transition-all ${value ? 'bg-emerald-500' : 'bg-slate-300'}`}>
        <div className={`w-4 h-4 rounded-none bg-white transition-all transform ${value ? 'translate-x-5' : 'translate-x-0'}`} />
      </div>
    )}
  </button>
);

export default Profile;
