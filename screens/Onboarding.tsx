
import React, { useState, useRef, useEffect } from 'react';
import { Heart, User, Users, ChevronRight, ArrowLeft, Loader2, ShieldCheck, Lock, Mail, ShieldAlert, BadgeCheck, Key, X, Check } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { UserRole } from '../types';
import { isValidCFFormat, isAdultCF } from '../utils/codiceFiscale';

const Onboarding: React.FC = () => {
  const { register, login, settings, forgetAccount, savedAccounts, forgotPassword, updatePassword } = usePharmaviaStore();
  const [mode, setMode] = useState<'welcome' | 'role' | 'auth' | 'admin' | 'forceReset'>('welcome');
  const [isLogin, setIsLogin] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [pairingCode, setPairingCode] = useState(''); 
  const [loyaltyCardNumber, setLoyaltyCardNumber] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const clickTimerRef = useRef<any>(null);

  // Detect secret admin portal URL: ?portal=admin
  // The URL param is stripped immediately so it never stays visible in the browser bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('portal') === 'admin') {
      setMode('admin');
      setError('');
      // Remove query param from URL — leaves no trace once the page loads
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Logo click: navigate back to welcome from any sub-screen (no admin trigger)
  const handleLogoClick = () => {
    if (mode !== 'welcome') { setMode('welcome'); setError(''); setSuccess(''); }
  };

  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'IT' ? 'it-IT' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const handleAction = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(''); setSuccess('');
    
    if (showForgot) {
      if (!email.trim()) { setError("INSERISCI LA TUA EMAIL"); return; }
      setIsLoading(true);
      const res = await forgotPassword(email.trim());
      setIsLoading(false);
      if (res.success) {
        setSuccess("EMAIL INVIATA! CONTROLLA LA TUA CASELLA DI POSTA.");
      } else {
        setError(res.error?.toUpperCase() || "ERRORE INVIO EMAIL");
      }
      return;
    }

    if (mode === 'forceReset') {
       if (password !== confirmPassword) { setError("LE PASSWORD NON COINCIDONO"); return; }
       if (password.length < 8) { setError("PASSWORD TROPPO CORTA (MIN 8 CARATTERI)"); return; }
       setIsLoading(true);
       const res = await updatePassword(password);
       setIsLoading(false);
       if (!res.success) setError(res.error || "ERRORE AGGIORNAMENTO");
       return;
    }

    if (!isLogin && password !== confirmPassword) {
      setError("LE PASSWORD NON COINCIDONO");
      return;
    }

    if (!isLogin && role === UserRole.CAREGIVER && !pairingCode) {
      setError("CODICE ACCOPPIAMENTO OBBLIGATORIO");
      return;
    }

    if (!isLogin && !consentAccepted && mode !== 'admin') {
      setError("DEVI ACCETTARE L'INFORMATIVA SULLA PRIVACY");
      return;
    }

    // Age verification via codice fiscale (required for all new registrations)
    if (!isLogin && mode !== 'admin') {
      if (!taxCode.trim()) {
        setError('CODICE FISCALE OBBLIGATORIO');
        return;
      }
      if (!isValidCFFormat(taxCode)) {
        setError('CODICE FISCALE NON VALIDO — VERIFICA IL FORMATO (16 CARATTERI)');
        return;
      }
      if (!isAdultCF(taxCode)) {
        setError('ACCESSO CONSENTITO SOLO A MAGGIORENNI (18+). ETA\' NON SUFFICIENTE.');
        return;
      }
    }

    setIsLoading(true);
    try {
      if (mode === 'admin') {
        // PIN is verified server-side via Edge Function — never stored in client bundle
        try {
          const { supabase } = await import('../supabaseClient');
          const { data, error } = await supabase.functions.invoke('verify-admin-pin', {
            body: { pin: adminPin }
          });
          if (error || !data?.valid) {
            setError("SECURITY PIN ERRATO");
            setIsLoading(false);
            return;
          }
        } catch {
          setError("VERIFICA PIN FALLITA - RIPROVA");
          setIsLoading(false);
          return;
        }
        
        const result = await login(adminEmail, adminPassword, true);
        if (result.success) {
           // Success
        } else {
           setError((result.error || 'ACCESSO FALLITO').toUpperCase());
        }
      } else if (isLogin) {
        const result = await login(email, password, false);
        if (result.success) {
           // Transition to app
        } else {
           setError((result.error || 'ACCESSO FALLITO').toUpperCase());
        }
      } else {
        if (role && name && email && password) { 
          const res = await register(role, name, email, password, loyaltyCardNumber, pairingCode, taxCode.toUpperCase().trim());
          if (res.success) {
            if ((res as any).requiresConfirmation) {
              setSuccess((res as any).message || "ACCOUNT CREATO! CONTROLLA L'EMAIL.");
              setIsLogin(true);
              setMode('auth');
              setPassword('');
              setConfirmPassword('');
            }
          } else {
            setError(res.error?.toUpperCase() || "ERRORE REGISTRAZIONE");
          }
        } else { setError('COMPILA TUTTI I CAMPI'); }
      }
    } catch (e: any) { 
      setError(e.message?.toUpperCase() || "ERRORE DI AUTENTICAZIONE"); 
    }
    finally { setIsLoading(false); }
  };

  const handleRecentAccountClick = (acc: any) => {
    setEmail(acc.email); setPassword(''); setIsLogin(true); setMode('auth');
  };

  const inputClass = `w-full p-4 pl-12 rounded-md border-2 outline-none transition-all font-bold ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/30 text-white focus:border-emerald-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'}`;

  return (
    <div className={`h-screen flex flex-col ${settings.isDarkMode ? 'bg-[#041a11] text-white' : 'bg-[#f8fafc] text-slate-900'} p-4 ${mode === 'admin' ? 'max-w-4xl' : 'max-w-md'} mx-auto overflow-hidden transition-all duration-500`} onClick={(e) => {
      if (settings.ttsEnabled) {
        const target = e.target as HTMLElement;
        const text = target.innerText || target.getAttribute('aria-label');
        if (text) speak(text);
      }
    }}>
      <div className="flex-none pt-4">
        {(mode !== 'welcome' && mode !== 'forceReset' || showForgot) && (
          <button 
            onClick={() => { if(showForgot) setShowForgot(false); else setMode('welcome'); setError(''); setSuccess(''); }}
            className={`p-4 rounded-md transition-all active:scale-90 z-20 ${settings.isDarkMode ? 'bg-emerald-950/40 text-emerald-500' : 'bg-slate-100 text-slate-500'}`}
          >
            <ArrowLeft size={24} strokeWidth={3} />
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-center relative overflow-y-auto no-scrollbar">

        {mode === 'welcome' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom duration-700">
            <div className="flex flex-col items-center">
              <button onClick={handleLogoClick} className="active:scale-95 transition-all">
                <img src="/pharmavia-logo.png" alt="PharmaVia" className={`w-52 ${settings.isDarkMode ? 'brightness-110' : ''}`} />
              </button>
              <div className="flex items-center space-x-2 mt-6 text-[9px] font-black uppercase tracking-[0.3em] opacity-40">
                 <ShieldCheck size={14} className="text-emerald-500" />
                 <span>Vault-Secured Ecosystem</span>
              </div>
            </div>

            <div className="space-y-4 pt-6">
              <button onClick={() => { setMode('role'); setIsLogin(false); setError(''); setSuccess(''); }} className="w-full py-6 bg-emerald-500 text-white rounded-md font-black text-xl shadow-xl shadow-emerald-500/10 active:scale-95 transition-all">Nuovo Account</button>
              <button onClick={() => { setMode('auth'); setIsLogin(true); setError(''); setSuccess(''); }} className={`w-full py-6 rounded-md font-black text-xl active:scale-95 transition-all ${settings.isDarkMode ? 'bg-emerald-950 text-white border border-emerald-900/20' : 'bg-slate-100 text-slate-900'}`}>Accedi</button>
            </div>
          </div>
        )}

        {(mode === 'auth' || mode === 'admin') && !showForgot && (
          <form onSubmit={handleAction} className="space-y-4 pt-4 pb-6 animate-in slide-in-from-right duration-500">
            <div className="flex items-center justify-between">
              <h2 className="text-3xl font-black tracking-tight">{mode === 'admin' ? 'Master Access' : (isLogin ? 'Bentornato' : 'Crea Profilo')}</h2>
              {mode === 'admin' && <ShieldAlert className="text-emerald-500 animate-pulse" size={32} />}
            </div>
            
            {error && <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-md text-red-500 font-bold text-center uppercase text-[10px]">{error}</div>}
            {success && <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-md text-emerald-500 font-bold text-center uppercase text-[10px]">{success}</div>}

            {/* Saved accounts quick-select (only on login screen) */}
            {isLogin && mode !== 'admin' && savedAccounts.length > 0 && !email && (
              <div className="space-y-2">
                <p className={`text-[9px] font-black uppercase tracking-widest opacity-40 px-1 ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Account salvati</p>
                {savedAccounts.map(acc => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleRecentAccountClick(acc)}
                    className={`w-full flex items-center justify-between p-4 rounded-xl border text-left transition-all active:scale-95 ${settings.isDarkMode ? 'bg-emerald-950/30 border-emerald-900/20' : 'bg-white border-slate-200 shadow-sm'}`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-black text-sm shrink-0">
                        {acc.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <p className={`font-bold text-sm leading-none ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{acc.name}</p>
                        <p className={`text-[10px] mt-0.5 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>{acc.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <ChevronRight size={16} className="text-emerald-500" />
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); forgetAccount(acc.email); }}
                        className="p-1.5 text-slate-300 hover:text-rose-400 transition-colors"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-4">
              {mode === 'admin' && (
                <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-md mb-4">
                  <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest text-center">Protocollo di Sicurezza Livello 4 Attivo</p>
                </div>
              )}
              
              {!isLogin && mode !== 'admin' && (
                <input
                  placeholder="Nome Completo"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  autoComplete="name"
                  className={inputClass}
                />
              )}
              <div className="relative">
                 <Mail size={20} className="absolute left-5 top-6 opacity-30" />
                 <input
                   type="email"
                   placeholder="Email"
                   value={mode === 'admin' ? adminEmail : email}
                   onChange={e => mode === 'admin' ? setAdminEmail(e.target.value) : setEmail(e.target.value)}
                   autoComplete="email"
                   inputMode="email"
                   className={inputClass}
                 />
              </div>
              
              {!isLogin && role === UserRole.CAREGIVER && mode !== 'admin' && (
                <div className="relative">
                   <Key size={20} className="absolute left-5 top-6 opacity-30" />
                   <input
                     placeholder="Codice Accoppiamento (PV-XXX) *"
                     value={pairingCode}
                     onChange={e => setPairingCode(e.target.value.toUpperCase())}
                     autoCapitalize="characters"
                     autoComplete="off"
                     className={inputClass}
                   />
                </div>
              )}

              {!isLogin && mode !== 'admin' && (
                <div className="relative">
                   <BadgeCheck size={20} className="absolute left-5 top-6 opacity-30 text-emerald-500" />
                   <input
                     placeholder="Numero Carta Fedeltà (Opzionale)"
                     value={loyaltyCardNumber}
                     onChange={e => setLoyaltyCardNumber(e.target.value)}
                     autoComplete="off"
                     className={inputClass}
                   />
                </div>
              )}

              {!isLogin && mode !== 'admin' && (
                <div className="relative">
                   <ShieldCheck size={20} className="absolute left-5 top-6 opacity-30 text-emerald-500" />
                   <input
                     placeholder="Codice Fiscale * (richiesto per verifica 18+)"
                     value={taxCode}
                     onChange={e => setTaxCode(e.target.value.toUpperCase())}
                     autoComplete="off"
                     maxLength={16}
                     className={inputClass}
                   />
                </div>
              )}

              <div className="relative">
                 <Lock size={20} className="absolute left-5 top-6 opacity-30" />
                 <input
                   type="password"
                   placeholder="Password"
                   value={mode === 'admin' ? adminPassword : password}
                   onChange={e => mode === 'admin' ? setAdminPassword(e.target.value) : setPassword(e.target.value)}
                   autoComplete={isLogin ? 'current-password' : 'new-password'}
                   className={inputClass}
                 />
              </div>

              {mode === 'admin' && (
                <div className="relative">
                   <ShieldCheck size={20} className="absolute left-5 top-6 opacity-30" />
                   <input
                     type="password"
                     placeholder="Security PIN"
                     value={adminPin}
                     onChange={e => setAdminPin(e.target.value)}
                     autoComplete="one-time-code"
                     inputMode="numeric"
                     className={inputClass}
                   />
                </div>
              )}

              {!isLogin && mode !== 'admin' && (
                <div className="relative">
                   <Lock size={20} className="absolute left-5 top-6 opacity-30" />
                   <input
                     type="password"
                     placeholder="Conferma Password"
                     value={confirmPassword}
                     onChange={e => setConfirmPassword(e.target.value)}
                     autoComplete="new-password"
                     className={inputClass}
                   />
                </div>
              )}

              {!isLogin && mode !== 'admin' && (
                <div className="flex items-start space-x-3 p-2">
                  <input 
                    type="checkbox" 
                    id="privacy-consent"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-1 h-5 w-5 rounded border-emerald-500 text-emerald-500 focus:ring-emerald-500"
                  />
                  <label htmlFor="privacy-consent" className={`text-[10px] font-bold leading-relaxed ${settings.isDarkMode ? 'text-white/60' : 'text-slate-500'}`}>
                    Ho letto e accetto l'<button type="button" onClick={() => (window as any).navigateTo('legal', 'privacy')} className="text-emerald-500 underline underline-offset-2">Informativa sulla Privacy</button> (Art. 9 GDPR) e i <button type="button" onClick={() => (window as any).navigateTo('legal', 'terms')} className="text-emerald-500 underline underline-offset-2">Termini di Servizio</button>.
                  </label>
                </div>
              )}
            </div>

            <button type="submit" disabled={isLoading} className="w-full py-6 bg-emerald-500 text-white rounded-md font-black text-xl shadow-xl flex items-center justify-center space-x-3 active:scale-95 transition-all">
              {isLoading ? <Loader2 className="animate-spin" /> : <span>{isLogin || mode === 'admin' ? 'Accedi' : 'Registrati'}</span>}
              <ChevronRight size={24} />
            </button>

            {isLogin && mode !== 'admin' && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => { setShowForgot(true); setError(''); setSuccess(''); }}
                  className={`text-[11px] font-bold underline underline-offset-4 transition-colors ${settings.isDarkMode ? 'text-white/40 hover:text-emerald-400' : 'text-slate-400 hover:text-emerald-600'}`}
                >
                  Password dimenticata?
                </button>
              </div>
            )}
          </form>
        )}

        {showForgot && (
          <form onSubmit={handleAction} className="space-y-5 pt-4 pb-6 animate-in slide-in-from-right duration-500">
            <div>
              <h2 className="text-3xl font-black tracking-tight">Reimposta Password</h2>
              <p className={`text-[11px] font-medium mt-2 leading-relaxed ${settings.isDarkMode ? 'text-white/50' : 'text-slate-500'}`}>
                Inserisci la tua email e ti invieremo un link per reimpostare la password.
              </p>
            </div>

            {error && <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-md text-red-500 font-bold text-center uppercase text-[10px]">{error}</div>}
            {success && <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-md text-emerald-500 font-bold text-center uppercase text-[10px]">{success}</div>}

            <div className="relative">
              <Mail size={20} className="absolute left-5 top-6 opacity-30" />
              <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} className={inputClass} />
            </div>

            <button type="submit" disabled={isLoading || !email.trim()} className="w-full py-6 bg-emerald-500 text-white rounded-md font-black text-xl shadow-xl flex items-center justify-center space-x-3 active:scale-95 transition-all disabled:opacity-40">
              {isLoading ? <Loader2 className="animate-spin" /> : <span>Invia Email di Reset</span>}
              <ChevronRight size={24} />
            </button>
          </form>
        )}
        
        {mode === 'role' && (
          <div className="space-y-10 animate-in fade-in duration-500">
            <h2 className="text-4xl font-black tracking-tight text-center">Inizia Come</h2>
            <div className="grid grid-cols-1 gap-6">
              <button onClick={() => { setRole(UserRole.BASE_PATIENT); setMode('auth'); setError(''); setSuccess(''); }} className={`p-8 rounded-md border-4 flex flex-col items-center space-y-4 transition-all hover:border-emerald-500 ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/20' : 'bg-slate-50 border-slate-100'}`}>
                <User size={32} className="text-emerald-500" />
                <h3 className="text-xl font-black text-emerald-500">Paziente</h3>
                <p className="text-[9px] font-bold opacity-40 uppercase tracking-widest">Utente Libero Base</p>
              </button>
              <button onClick={() => { setRole(UserRole.CAREGIVER); setMode('auth'); setError(''); setSuccess(''); }} className={`p-8 rounded-md border-4 flex flex-col items-center space-y-4 transition-all hover:border-emerald-500 ${settings.isDarkMode ? 'bg-emerald-950/20 border-emerald-900/20' : 'bg-slate-50 border-slate-100'}`}>
                <Users size={32} className="text-emerald-500" />
                <h3 className="text-xl font-black text-emerald-500">Caregiver</h3>
                <p className="text-[9px] font-bold opacity-40 uppercase tracking-widest">Sponsorship Obbligatoria</p>
              </button>
            </div>
            <p className="text-[10px] text-center font-bold opacity-30 uppercase px-12 leading-relaxed">Se sei un caregiver, devi avere il codice PV della persona che intendi assistere.</p>
          </div>
        )}
      </div>
      <div className="py-8 text-center space-y-4">
        <div className="flex justify-center space-x-4 opacity-40">
           <button onClick={() => (window as any).navigateTo('legal', 'privacy')} className="text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors">Privacy</button>
           <button onClick={() => (window as any).navigateTo('legal', 'terms')} className="text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors">Termini</button>
           <button onClick={() => (window as any).navigateTo('legal', 'impressum')} className="text-[9px] font-black uppercase tracking-widest hover:text-emerald-500 transition-colors">Impressum</button>
        </div>
        <div className="opacity-20 flex items-center justify-center">
           <BadgeCheck size={14} className="mr-2" /> 
           <span className="text-[10px] font-black uppercase tracking-widest">Pharmavia Data Vault</span>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
