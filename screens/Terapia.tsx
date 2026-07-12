
import React, { useState, useMemo, useRef } from 'react';
import { 
  Plus, Package, Edit2, CheckCircle2, ShieldAlert, ShoppingBag, X, ArrowLeft,
  Trash2, AlertTriangle, Loader2, Check, Archive, RotateCcw, ChevronDown, ChevronUp,
  Truck, MapPin
} from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { UserRole } from '../types';

// ── Refill Status Tracker ─────────────────────────────────────────────────────
// Defined BEFORE Terapia so it's in scope when Terapia renders it.
const RefillStatusTracker: React.FC<{
  request: import('../types').RefillRequest;
  isDarkMode: boolean;
  onCancel?: () => void;
}> = ({ request, isDarkMode, onCancel }) => {
  const isDelivery = request.fulfillmentType === 'DELIVERY';
  const steps = [
    { label: 'Inviata', done: true, active: false },
    { label: 'Pronta', done: request.status !== 'PENDING', active: request.status === 'PENDING' },
    { label: isDelivery ? 'Consegna' : 'Ritiro', done: request.status === 'PICKED_UP' || request.status === 'DELIVERED', active: request.status === 'READY' },
  ];
  const isReady = request.status === 'READY';
  return (
    <div className={`p-4 rounded-2xl border animate-in slide-in-from-bottom duration-200 ${isReady ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-amber-500/5 border-amber-500/20'}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          {isDelivery && <Truck size={12} className="text-amber-500" />}
          <p className={`text-xs font-black ${isReady ? 'text-emerald-600' : 'text-amber-600'}`}>
            {isReady
              ? isDelivery ? 'Farmaco in arrivo!' : 'Pronto in farmacia!'
              : 'In elaborazione dalla farmacia...'}
          </p>
        </div>
        {request.status === 'PENDING' && onCancel && (
          <button onClick={onCancel} className="text-[9px] font-black text-rose-400 uppercase tracking-wider px-2 py-1 hover:text-rose-600 transition-colors">Annulla</button>
        )}
      </div>
      <div className="flex items-center">
        {steps.map((step, i) => (
          <React.Fragment key={i}>
            <div className="flex flex-col items-center">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black transition-all ${step.done ? 'bg-emerald-500 text-white' : step.active ? 'bg-amber-500 text-white animate-pulse' : (isDarkMode ? 'bg-slate-700 text-slate-500' : 'bg-slate-200 text-slate-400')}`}>
                {step.done ? '✓' : i + 1}
              </div>
              <p className={`text-[8px] font-bold uppercase mt-1 ${step.done ? 'text-emerald-500' : step.active ? 'text-amber-500' : 'text-slate-400'}`}>{step.label}</p>
            </div>
            {i < 2 && <div className={`flex-1 h-0.5 mx-1 mb-3 rounded-full ${step.done ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
          </React.Fragment>
        ))}
      </div>
      {request.deliveryAddress && (
        <p className={`text-[10px] font-semibold mt-2 flex items-center space-x-1 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
          <MapPin size={10} className="shrink-0" /><span>{request.deliveryAddress}</span>
        </p>
      )}
    </div>
  );
};
// ─────────────────────────────────────────────────────────────────────────────

interface TerapiaProps {
  onAddClick: (medId?: string | null) => void;
}

const Terapia: React.FC<TerapiaProps> = ({ onAddClick }) => {
  const { 
    medications, currentUser, activePatientId, setActivePatient,
    connections, requestRefill, deleteMedication, updateMedication, updateRefillStatus,
    pharmacies, refillRequests, registeredUsers, settings, setToast
  } = usePharmaviaStore();

  const [isListView, setIsListView] = useState(true);
  const toggleView = () => setIsListView(v => !v);
  
  const [showHubInfo, setShowHubInfo] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRefillId, setConfirmRefillId] = useState<string | null>(null);
  // Swipe-to-delete state for the list view
  const [swipedMedId, setSwipedMedId] = useState<string | null>(null);
  const swipeStartRef = useRef<{ x: number }>({ x: 0 });
  const [requestingMedId, setRequestingMedId] = useState<string | null>(null);
  const [expandedMedId, setExpandedMedId] = useState<string | null>(null);
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  // Delivery / fulfillment choice
  const [showFulfillmentSheet, setShowFulfillmentSheet] = useState(false);
  const [pendingRefillMedId, setPendingRefillMedId] = useState<string | null>(null);
  const [chosenFulfillment, setChosenFulfillment] = useState<'PICKUP' | 'DELIVERY'>('PICKUP');
  const [deliveryAddr, setDeliveryAddr] = useState('');
  
  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'IT' ? 'it-IT' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;
  const targetPatientId = isCaregiver ? activePatientId : currentUser?.id;
  
  const patientProfile = registeredUsers.find(u => u.id === targetPatientId) || currentUser;

  // myPharmacyData MUST come after patientProfile — it reads patientProfile?.pharmacyId
  const myPharmacyData = pharmacies.find(p => p.id === patientProfile?.pharmacyId);

  const connection = isCaregiver && targetPatientId 
    ? connections.find(c => String(c.caregiverId) === String(currentUser?.id) && String(c.patientId) === String(targetPatientId))
    : null;

  const hasViewPermission = !isCaregiver || connection?.permissions.view;
  const canEdit = !isCaregiver || connection?.permissions.edit;
  const isLicensed = !!patientProfile?.pharmacyId;

  const activeMeds = useMemo(() => medications.filter(m => String(m.patientId) === String(targetPatientId) && !m.isArchived), [medications, targetPatientId]);
  const archivedMeds = useMemo(() => medications.filter(m => String(m.patientId) === String(targetPatientId) && m.isArchived), [medications, targetPatientId]);

  const handleRefill = async (medicationId: string, ft: 'PICKUP' | 'DELIVERY' = 'PICKUP', addr?: string) => {
    if (!targetPatientId || !patientProfile?.pharmacyId || requestingMedId) return;
    setRequestingMedId(medicationId);
    try {
      const res = await requestRefill(targetPatientId, patientProfile.pharmacyId, medicationId, ft, addr);
      if (res.success) {
        setShowSuccessToast(true);
        setConfirmRefillId(null);
        setShowFulfillmentSheet(false);
        setTimeout(() => setShowSuccessToast(false), 3000);
      } else {
        // Close the sheet first so the error toast is visible at the bottom
        setShowFulfillmentSheet(false);
        setConfirmRefillId(null);
        setTimeout(() => {
          setToast("Errore: " + (res.error || "Riprova più tardi."), "error");
        }, 100);
      }
    } catch (err) {
      console.error("Refill Request System Error", err);
    } finally {
      setRequestingMedId(null);
      setPendingRefillMedId(null);
    }
  };

  const initiateRefill = (medicationId: string) => {
    // Show the fulfillment sheet (Ritiro / Consegna) for all hub patients.
    // Previously gated on myPharmacyData?.supportsDelivery but that prevented
    // caregivers from seeing the delivery option if the pharmacy flag wasn't set.
    if (isLicensed) {
      setPendingRefillMedId(medicationId);
      setChosenFulfillment('PICKUP');
      // Pre-fill delivery address from patient profile (falls back to caregiver's own)
      setDeliveryAddr(patientProfile?.deliveryAddress || currentUser?.deliveryAddress || '');
      setShowFulfillmentSheet(true);
    } else {
      setConfirmRefillId(medicationId);
    }
  };

  const handleDelete = async (id: string) => {
    if (isCaregiver && !connection?.permissions.edit) {
      setToast("Non hai il permesso di eliminare terapie", "error");
      return;
    }
    await deleteMedication(id);
    setConfirmDeleteId(null);
  };

  const handleToggleArchive = async (id: string, currentlyArchived: boolean) => {
    if (isCaregiver && !connection?.permissions.edit) {
      setToast("Non hai il permesso di archiviare terapie", "error");
      return;
    }
    await updateMedication(id, { isArchived: !currentlyArchived });
  };

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-slate-900/40' : 'bg-white';
  const borderColor = settings.isDarkMode ? 'border-emerald-500/10' : 'border-slate-200';

  return (
    <>
    <div className="space-y-6 pb-24 animate-in fade-in duration-500 max-w-md mx-auto relative" onClick={(e) => {
      if (settings.ttsEnabled) {
        const target = e.target as HTMLElement;
        const text = target.innerText || target.getAttribute('aria-label');
        if (text) speak(text);
      }
    }}>
      {showSuccessToast && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[200] px-6 py-3 bg-emerald-500 text-white rounded-full shadow-2xl flex items-center space-x-3 animate-in slide-in-from-top duration-300"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}
        >
          <Check size={18} strokeWidth={4} />
          <span className="text-xs font-black uppercase tracking-widest">Richiesta Inviata!</span>
        </div>
      )}

      <header className="flex justify-between items-center px-1">
        <div className="flex items-center gap-3">
          {isCaregiver && (
            <button
              onClick={() => (window as any).navigateTo?.('oggi')}
              className={`p-2.5 rounded-xl active:scale-90 transition-all ${settings.isDarkMode ? 'bg-emerald-950 text-emerald-500' : 'bg-slate-100 text-slate-500'}`}
            >
              <ArrowLeft size={18} strokeWidth={2.5} />
            </button>
          )}
          <div>
            <h1 className={`text-2xl font-black tracking-tight ${textColor} leading-none`}>Piano Terapia</h1>
            <p className="text-[9px] font-black uppercase text-emerald-500 tracking-[0.2em] mt-1 opacity-60">Gestione Salute</p>
          </div>
        </div>
        {canEdit && hasViewPermission && (
          <button 
            id="add-med-button"
            onClick={() => onAddClick(null)} 
            className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-lg active:scale-90 transition-all"
          >
            <Plus size={24} strokeWidth={3} />
          </button>
        )}
      </header>

      {!hasViewPermission ? (
        <div className={`p-10 rounded-2xl border ${borderColor} ${cardBg} text-center space-y-6`}>
          <div className="w-20 h-20 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center mx-auto">
            <ShieldAlert size={40} />
          </div>
          <div className="space-y-2">
            <h2 className={`text-xl font-black tracking-tight ${textColor}`}>Accesso Negato</h2>
            <p className="text-xs font-medium opacity-50 leading-relaxed">
              Il paziente ha rimosso i tuoi permessi di visualizzazione. Contatta il paziente per ripristinare l'accesso.
            </p>
          </div>
        </div>
      ) : (
        <>
          {isLicensed ? (
        <div className={`p-5 rounded-2xl border flex items-center justify-between shadow-xl group hover:scale-[1.02] transition-all duration-300 ${settings.isDarkMode ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'}`}>
           <div className="flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                 <ShoppingBag size={22} strokeWidth={3} />
              </div>
              <div className="flex-1 min-w-0">
                 <p className="text-[8px] font-black uppercase text-emerald-500 mb-0.5 tracking-wider">Hub Premium Attivo</p>
                 <h4 className={`font-black text-lg ${textColor} leading-none truncate`}>
                   {pharmacies.find(p => p.id === patientProfile?.pharmacyId)?.name || 'Partner Collegato'}
                 </h4>
              </div>
           </div>
           <CheckCircle2 size={18} className="text-emerald-500 opacity-40 shrink-0 group-hover:opacity-100 transition-opacity" />
        </div>
      ) : showHubInfo && (
        <div className={`p-4 rounded-2xl border shadow-sm animate-in slide-in-from-top duration-500 ${settings.isDarkMode ? 'bg-amber-500/5 border-amber-500/20' : 'bg-amber-50 border-amber-200'}`}>
           <div className="flex items-center justify-between gap-3">
              <div className="flex items-center space-x-3 flex-1 min-w-0">
                 <ShieldAlert size={18} className="text-amber-500 shrink-0" />
                 <p className={`text-[10px] font-bold leading-tight ${settings.isDarkMode ? 'text-amber-500/60' : 'text-amber-700'}`}>Attiva il ritiro smart in farmacia per saltare la coda.</p>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                 <button
                   onClick={() => (window as any).navigateTo?.('farmacie')}
                   className="px-3 py-1.5 bg-amber-500 text-white text-[9px] font-black uppercase tracking-wider rounded-lg active:scale-95 transition-all whitespace-nowrap"
                 >
                   Trova Hub
                 </button>
                 <button onClick={() => setShowHubInfo(false)} className="p-1.5 hover:bg-amber-500/10 rounded-lg transition-colors"><X size={13} className="text-amber-500/40" /></button>
              </div>
           </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between px-2">
          <h3 className={`text-[9px] font-black uppercase tracking-[0.4em] ${textColor} opacity-30`}>Terapie Attive</h3>
          <button 
            onClick={toggleView}
            className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-md transition-all ${isListView ? 'bg-emerald-500 text-white' : 'bg-emerald-500/10 text-emerald-500'}`}
          >
            {isListView ? 'Lista' : 'Card'}
          </button>
        </div>
        <div className={isListView ? "space-y-1" : "space-y-3"}>
          {activeMeds.length > 0 ? activeMeds.map((m) => {
            // Use the medication's own threshold, not a hardcoded value
            const lowStock = m.totalDoses > 0 && m.remainingDoses <= m.lowStockThreshold;
            const activeRequest = refillRequests.find(r => 
              String(r.patientId) === String(targetPatientId) && 
              String(r.medicationId) === String(m.id) && 
              (r.status === 'PENDING' || r.status === 'READY')
            );

            const isConfirmingDelete = confirmDeleteId === m.id;
            const isConfirmingRefill = confirmRefillId === m.id;
            const isRequestingThis = requestingMedId === m.id;

            if (isListView && !isConfirmingDelete && !isConfirmingRefill) {
              const isExpanded = expandedMedId === m.id;
              const isSwiped = swipedMedId === m.id;
              return (
                <div key={m.id} className="relative overflow-hidden rounded-xl" style={{ touchAction: 'pan-y' }}>
                  {/* Delete action revealed by swipe */}
                  {canEdit && (
                    <button
                      className="absolute right-0 inset-y-0 w-16 bg-rose-500 flex items-center justify-center rounded-r-xl"
                      onClick={e => { e.stopPropagation(); setSwipedMedId(null); setConfirmDeleteId(m.id); }}
                    >
                      <Trash2 size={20} className="text-white" />
                    </button>
                  )}
                  {/* Card slides left to reveal the delete button */}
                  <div
                    style={{ transform: isSwiped ? 'translateX(-64px)' : 'translateX(0)', transition: 'transform 0.25s cubic-bezier(0.4,0,0.2,1)' }}
                    className={`flex flex-col p-3 rounded-xl border ${cardBg} ${borderColor} shadow-sm`}
                    onTouchStart={e => {
                      // stopPropagation prevents this swipe from also triggering
                      // the parent <main> tab-switch gesture handler.
                      e.stopPropagation();
                      swipeStartRef.current.x = e.touches[0].clientX;
                    }}
                    onTouchEnd={e => {
                      e.stopPropagation();
                      const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
                      if (dx < -50 && canEdit) { setSwipedMedId(m.id); setExpandedMedId(null); }
                      else if (dx > 30) { setSwipedMedId(null); }
                    }}
                    onClick={() => {
                      if (isSwiped) { setSwipedMedId(null); return; }
                      setExpandedMedId(isExpanded ? null : m.id);
                    }}
                  >
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center space-x-3 flex-1 min-w-0">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${lowStock ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        <Package size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className={`font-black text-sm leading-tight ${textColor} truncate`}>{m.name}</h4>
                        <div className="flex items-center space-x-2 flex-wrap gap-y-0.5">
                          <p className="text-[10px] font-bold opacity-40 uppercase tracking-tight">{m.dosage}</p>
                          {activeRequest && (
                            <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${activeRequest.status === 'READY' ? 'bg-blue-500 text-white' : 'bg-emerald-500/10 text-emerald-500'}`}>
                              {activeRequest.status === 'READY' ? 'Pronto' : 'Inviato'}
                            </span>
                          )}
                          {lowStock && (
                            <span className="text-[8px] font-black text-amber-500">⚠️ scorta bassa</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-4">
                      <div className="text-right">
                        <p className={`text-sm font-black leading-none ${lowStock ? 'text-rose-500' : 'text-emerald-500'}`}>{m.remainingDoses}</p>
                        <p className="text-[8px] font-black uppercase opacity-30">Unità</p>
                      </div>
                      <ChevronDown size={14} className={`transition-transform ${isExpanded ? 'rotate-180' : ''} opacity-20`} />
                    </div>
                  </div>
                  
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-emerald-500/5 space-y-3 animate-in slide-in-from-top duration-200">
                      {m.instructions && (
                        <p className="text-[10px] font-medium opacity-40 italic leading-tight">
                          {m.instructions}
                        </p>
                      )}
                      {canEdit && (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-1">
                            <button 
                              onClick={(e) => { e.stopPropagation(); onAddClick(m.id); }} 
                              className="p-3 text-emerald-500 hover:bg-emerald-500/10 rounded-xl transition-colors flex items-center space-x-2"
                            >
                              <Edit2 size={16} />
                              <span className="text-[9px] font-black uppercase tracking-widest">Modifica</span>
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); initiateRefill(m.id); }} 
                              disabled={!isLicensed || !!activeRequest || isRequestingThis}
                              className={`p-3 rounded-xl transition-colors flex items-center space-x-2 ${(!isLicensed || !!activeRequest) ? 'text-slate-400 opacity-20' : 'text-blue-500 hover:bg-blue-500/10'}`}
                            >
                              <ShoppingBag size={16} />
                              <span className="text-[9px] font-black uppercase tracking-widest">Refill</span>
                            </button>
                          </div>
                          <div className="flex items-center space-x-1">
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleToggleArchive(m.id, false); }} 
                              className="p-3 text-amber-500 hover:bg-amber-500/10 rounded-xl transition-colors"
                            >
                              <Archive size={16} />
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(m.id); }} 
                              className="p-3 text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  </div>
                </div>
              );
            }

            return (
              <div key={m.id} className={`p-6 rounded-2xl border ${cardBg} ${borderColor} shadow-md transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:border-emerald-500/20`}>
              {isConfirmingDelete ? (
                <div className="py-4 space-y-4 animate-in zoom-in duration-200">
                   <div className="flex flex-col items-center text-center space-y-2">
                      <AlertTriangle size={32} className="text-rose-500" />
                      <p className="text-xs font-black uppercase text-rose-500 tracking-widest leading-none">Eliminare Terapia?</p>
                      <p className={`text-[10px] font-bold opacity-40 ${textColor}`}>Tutti i dati verranno rimossi da Pharmavia.</p>
                   </div>
                   <div className="grid grid-cols-2 gap-3">
                      <button onClick={() => handleDelete(m.id)} className="py-3 bg-rose-500 text-white rounded-xl font-black text-[10px] uppercase shadow-lg shadow-rose-500/20 active:scale-95 transition-all">Elimina</button>
                      <button onClick={() => setConfirmDeleteId(null)} className="py-3 bg-slate-500/10 text-slate-500 rounded-xl font-black text-[10px] uppercase active:scale-95 transition-all">Annulla</button>
                   </div>
                </div>
              ) : isConfirmingRefill ? (
                <div className="py-4 space-y-4 animate-in zoom-in duration-200">
                   <div className="flex flex-col items-center text-center space-y-2">
                      <ShoppingBag size={32} className="text-emerald-500" />
                      <p className="text-xs font-black uppercase text-emerald-500 tracking-widest leading-none">Confermare Prenotazione?</p>
                      <p className={`text-[10px] font-bold opacity-40 ${textColor}`}>Verrà inviata una richiesta di ritiro alla tua farmacia.</p>
                   </div>
                   <div className="grid grid-cols-2 gap-3">
                      <button 
                        disabled={isRequestingThis}
                        onClick={() => handleRefill(m.id, 'PICKUP')} 
                        className="py-3 bg-emerald-500 text-white rounded-xl font-black text-[10px] uppercase shadow-lg shadow-emerald-500/20 active:scale-95 transition-all flex items-center justify-center space-x-2"
                      >
                        {isRequestingThis && <Loader2 size={12} className="animate-spin" />}
                        <span>Conferma Ritiro</span>
                      </button>
                      <button onClick={() => setConfirmRefillId(null)} className="py-3 bg-slate-500/10 text-slate-500 rounded-xl font-black text-[10px] uppercase active:scale-95 transition-all">Annulla</button>
                   </div>
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-start mb-6">
                    <div className="flex items-start space-x-4 flex-1">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${lowStock ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        <Package size={24} />
                      </div>
                      <div className="flex-1">
                        <h4 className={`font-black text-xl leading-tight mb-1 ${textColor} break-words`}>{m.name}</h4>
                        <p className="text-[11px] font-bold opacity-40 uppercase tracking-tight">{m.dosage}</p>
                        {m.instructions && <p className="text-[10px] font-medium opacity-30 italic mt-2 leading-tight line-clamp-2">{m.instructions}</p>}
                        {lowStock && (
                          <p className="text-[9px] font-black text-amber-500 mt-1">⚠️ Scorta bassa — ordina presto</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right ml-4 shrink-0">
                      <p className={`text-2xl font-black leading-none ${lowStock ? 'text-rose-500' : 'text-emerald-500'}`}>{m.remainingDoses}</p>
                      <p className="text-[9px] font-black uppercase opacity-30 mt-1">Unità</p>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    {activeRequest ? (
                      <RefillStatusTracker
                        request={activeRequest}
                        isDarkMode={settings.isDarkMode}
                        onCancel={activeRequest.status === 'PENDING' ? () => updateRefillStatus(activeRequest.id, 'CANCELLED') : undefined}
                      />
                    ) : (
                      <button 
                        disabled={!isLicensed || isRequestingThis || !canEdit}
                        onClick={() => initiateRefill(m.id)} 
                        className={`w-full py-4 rounded-xl font-black text-[11px] uppercase transition-all border flex items-center justify-center space-x-2 shadow-sm ${
                          !isLicensed 
                            ? 'bg-slate-500/5 border-slate-500/20 text-slate-500 opacity-20' 
                            : lowStock 
                              ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/20 active:scale-95' 
                              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500 hover:bg-emerald-500 hover:text-white active:scale-95'
                        }`}
                      >
                        {isRequestingThis && <Loader2 size={14} className="animate-spin" />}
                        <span>
                          {isRequestingThis ? 'Invio...' 
                            : !canEdit ? 'Senza Permesso'
                            : isLicensed ? (lowStock ? 'Rifornimento Urgente' : 'Prenota Ritiro') 
                            : 'Hub non attivo'}
                        </span>
                      </button>
                    )}
                    {canEdit && (
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100/10">
                        <div className="flex items-center gap-1">
                          <button onClick={() => onAddClick(m.id)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-emerald-500 hover:bg-emerald-500/10 active:scale-90 transition-all">
                            <Edit2 size={14} />
                            <span className="text-[9px] font-black uppercase tracking-wide">Modifica</span>
                          </button>
                          <button onClick={() => initiateRefill(m.id)} disabled={!isLicensed || isRequestingThis || !!activeRequest} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-blue-500 hover:bg-blue-500/10 active:scale-90 transition-all disabled:opacity-20">
                            <ShoppingBag size={14} />
                            <span className="text-[9px] font-black uppercase tracking-wide">Refill</span>
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button onClick={() => handleToggleArchive(m.id, false)} className="p-2.5 rounded-xl text-amber-500 hover:bg-amber-500/10 active:scale-90 transition-all">
                            <Archive size={15} />
                          </button>
                          {!activeRequest && (
                            <button onClick={() => setConfirmDeleteId(m.id)} className="p-2.5 rounded-xl text-rose-400 hover:bg-rose-500/10 active:scale-90 transition-all">
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        }) : (
          <div className="py-20 text-center opacity-20 font-black uppercase tracking-[0.4em] text-[10px]">
            Nessun farmaco nel piano
          </div>
        )}
      </div>
    </div>

    {archivedMeds.length > 0 && (
          <div className="mt-10 pt-6 border-t border-emerald-950/20">
            <button 
              onClick={() => setShowArchived(!showArchived)}
              className="w-full flex items-center justify-between p-4 bg-emerald-950/10 rounded-xl border border-emerald-900/10 active:scale-[0.98] transition-all"
            >
              <div className="flex items-center space-x-3 text-emerald-500/60 font-black text-[10px] uppercase tracking-widest">
                <Archive size={16} />
                <span>Terapie Archiviate ({archivedMeds.length})</span>
              </div>
              {showArchived ? <ChevronUp size={18} className="text-emerald-500/40" /> : <ChevronDown size={18} className="text-emerald-500/40" />}
            </button>
            
            {showArchived && (
              <div className="mt-4 space-y-3 animate-in slide-in-from-top duration-300">
                {archivedMeds.map(m => {
                  const isConfirmingArchivedDelete = confirmDeleteId === m.id;
                  return (
                  <div key={m.id} className={`p-4 rounded-xl border ${cardBg} ${borderColor} opacity-60 shadow-sm transition-all ${isConfirmingArchivedDelete ? 'opacity-100' : ''}`}>
                    {isConfirmingArchivedDelete ? (
                      <div className="space-y-3 animate-in zoom-in duration-200">
                        <div className="flex flex-col items-center text-center space-y-1">
                          <AlertTriangle size={24} className="text-rose-500" />
                          <p className="text-xs font-black uppercase text-rose-500 tracking-widest">Eliminare definitivamente?</p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button onClick={() => { setConfirmDeleteId(null); handleDelete(m.id); }} className="py-2.5 bg-rose-500 text-white rounded-xl font-black text-[10px] uppercase shadow-lg active:scale-95 transition-all">Elimina</button>
                          <button onClick={() => setConfirmDeleteId(null)} className="py-2.5 bg-slate-500/10 text-slate-500 rounded-xl font-black text-[10px] uppercase active:scale-95 transition-all">Annulla</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-500/10 text-slate-500 flex items-center justify-center">
                            <Package size={18} />
                          </div>
                          <div>
                            <h4 className={`font-black text-sm ${textColor}`}>{m.name}</h4>
                            <p className="text-[8px] font-bold uppercase opacity-40">{m.dosage}</p>
                          </div>
                        </div>
                        {canEdit && (
                          <div className="flex space-x-1">
                            <button onClick={() => handleToggleArchive(m.id, true)} className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg border border-emerald-500/10 active:scale-90">
                               <RotateCcw size={16} />
                            </button>
                            <button onClick={() => setConfirmDeleteId(m.id)} className="p-2 bg-rose-500/10 text-rose-500 rounded-lg border border-rose-500/10 active:scale-90">
                               <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </>
      )}
    </div>

    {/* ── Fulfillment Choice Sheet ───────────────────────────────────── */}
    {showFulfillmentSheet && (
      <div
        className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 backdrop-blur-sm"
        onClick={() => setShowFulfillmentSheet(false)}
      >
        <div
          className={`w-full max-w-md rounded-t-3xl p-6 space-y-5 shadow-2xl ${settings.isDarkMode ? 'bg-slate-900' : 'bg-white'}`}
          onClick={e => e.stopPropagation()}
        >
          <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto" />
          <h3 className={`text-xl font-black text-center ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>
            Come vuoi ricevere il farmaco?
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setChosenFulfillment('PICKUP')}
              className={`p-5 rounded-2xl border-2 flex flex-col items-center space-y-2 transition-all active:scale-95 ${chosenFulfillment === 'PICKUP' ? 'border-emerald-500 bg-emerald-500/10' : (settings.isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50')}`}
            >
              <ShoppingBag size={30} className={chosenFulfillment === 'PICKUP' ? 'text-emerald-500' : 'text-slate-400'} />
              <p className={`font-black text-sm ${chosenFulfillment === 'PICKUP' ? (settings.isDarkMode ? 'text-white' : 'text-slate-900') : 'text-slate-400'}`}>Ritiro in Farmacia</p>
              <p className="text-[10px] font-semibold text-slate-400">Gratuito</p>
            </button>
            <button
              onClick={() => setChosenFulfillment('DELIVERY')}
              className={`p-5 rounded-2xl border-2 flex flex-col items-center space-y-2 transition-all active:scale-95 ${chosenFulfillment === 'DELIVERY' ? 'border-amber-500 bg-amber-500/10' : (settings.isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50')}`}
            >
              <Truck size={30} className={chosenFulfillment === 'DELIVERY' ? 'text-amber-500' : 'text-slate-400'} />
              <p className={`font-black text-sm ${chosenFulfillment === 'DELIVERY' ? (settings.isDarkMode ? 'text-white' : 'text-slate-900') : 'text-slate-400'}`}>Consegna a Casa</p>
              <p className="text-[10px] font-semibold text-slate-400">Entro {myPharmacyData?.deliveryRadius ?? 5} km</p>
            </button>
          </div>

          {chosenFulfillment === 'DELIVERY' && (
            <div className="animate-in slide-in-from-top duration-200 space-y-2">
              <div className="relative">
                <MapPin size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
                <input
                  placeholder="Indirizzo di consegna (Via, Numero, Città)..."
                  value={deliveryAddr}
                  onChange={e => setDeliveryAddr(e.target.value)}
                  className={`w-full p-4 pl-11 rounded-xl font-semibold text-sm outline-none focus:ring-2 focus:ring-amber-500 ${settings.isDarkMode ? 'bg-slate-800 border border-slate-700 text-white placeholder-slate-600' : 'bg-slate-50 border border-slate-200'}`}
                  autoFocus
                />
              </div>
            </div>
          )}

          <button
            disabled={!!requestingMedId || (chosenFulfillment === 'DELIVERY' && !deliveryAddr.trim())}
            onClick={() => pendingRefillMedId && handleRefill(pendingRefillMedId, chosenFulfillment, deliveryAddr.trim() || undefined)}
            className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-lg shadow-emerald-500/20 active:scale-95 disabled:opacity-30 transition-all flex items-center justify-center space-x-2"
          >
            {requestingMedId ? <Loader2 size={16} className="animate-spin" /> : null}
            <span>Conferma Prenotazione</span>
          </button>
        </div>
      </div>
    )}
    </>
  );
};

// ─────────────────────────────────────────────────────────────────────────────

export default Terapia;
