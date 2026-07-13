
import React, { useState, useEffect, useRef } from 'react';
import { X, Clock, ChevronRight, Plus, Trash2, ShoppingBag, Check, Loader2 } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { Medication, UserRole } from '../types';

interface AddMedicationProps {
  onClose: () => void;
  editMedicationId?: string | null;
}

const DAYS_OF_WEEK = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

const AddMedication: React.FC<AddMedicationProps> = ({ onClose, editMedicationId }) => {
  const { 
    addMedication, updateMedication, medications, 
    currentUser, activePatientId, 
    pharmacies, registeredUsers, settings
  } = usePharmaviaStore();
  
  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Separate dosage qty/unit state to avoid number-input keyboard issues on iOS
  // dosageQtyStr = raw displayed string (allows typing "0.5" without intermediate rejection)
  // dosageQty    = parsed number (used for math and validation)
  const [dosageQty, setDosageQty] = useState<number | ''>(1);
  const [dosageQtyStr, setDosageQtyStr] = useState<string>('1');
  const [dosageUnit, setDosageUnit] = useState('compressa');
  const [stockQty, setStockQty] = useState<number | ''>(0);
  const [thresholdQty, setThresholdQty] = useState<number | ''>(5);
  // When true the user has typed their own threshold → skip auto-suggest
  const [thresholdManuallySet, setThresholdManuallySet] = useState(false);
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(0);

  const syncDosage = (qty: number, unit: string) => {
    setFormData(prev => ({ ...prev, dosage: `${qty} ${unit}` }));
  };

  // Auto threshold = 7 days of doses → sensible low-stock headroom for re-ordering
  const computeAutoThreshold = (dQty: number, times: string[]) =>
    Math.max(1, Math.ceil(dQty * Math.max(1, times.length) * 7));

  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;
  const targetPatientId = isCaregiver ? activePatientId : (currentUser?.id || '');
  const targetPatient = registeredUsers.find(u => u.id === targetPatientId) || currentUser;
  const isHubPatient = targetPatient?.role === UserRole.HUB_PATIENT;
  const userHubId = targetPatient?.pharmacyId;
  const userHub = pharmacies.find(p => p.id === userHubId);

  const [formData, setFormData] = useState<Omit<Medication, 'id'>>({
    patientId: '', 
    name: '', 
    dosage: '', 
    instructions: '', 
    frequency: 'daily', 
    days: [...DAYS_OF_WEEK], 
    times: ['08:00'], 
    remainingDoses: 0, 
    totalDoses: 0,
    lowStockThreshold: 5,
    addedBy: currentUser?.id || '', 
    preferredPharmacyId: '', 
    isArchived: false
  });

  useEffect(() => {
    if (editMedicationId) {
      const medToEdit = medications.find(m => m.id === editMedicationId);
      if (medToEdit) { 
        const { id, ...rest } = medToEdit; 
        const safePatientId: string = targetPatientId !== null ? targetPatientId : '';
        setFormData({ ...rest, patientId: safePatientId });
        // Seed all steppers from existing values
        const parts = (rest.dosage || '1 compressa').split(' ');
        const qty = parseFloat(parts[0]) || 1;
        const unit = parts.slice(1).join(' ') || 'compressa';
        setDosageQty(qty);
        setDosageQtyStr(String(qty));
        setDosageUnit(unit);
        setStockQty(rest.remainingDoses ?? 0);
        setThresholdQty(rest.lowStockThreshold ?? 5);
        setReminderMinutesBefore(rest.reminderMinutesBefore ?? 0);
        // Don't auto-override an existing medication's threshold
        setThresholdManuallySet(true);
      }
    } else {
      setFormData(prev => ({ 
        ...prev, 
        patientId: targetPatientId || '', 
        addedBy: currentUser?.id || '',
        preferredPharmacyId: isHubPatient ? userHubId || '' : '',
        dosage: `${dosageQty} ${dosageUnit}`,
      }));
    }
  }, [editMedicationId, medications, targetPatientId, isHubPatient, userHubId, currentUser]);

  // Whenever dosage quantity or schedule changes, refresh the auto-suggested threshold
  // (skipped once the user has manually typed their own value)
  useEffect(() => {
    if (thresholdManuallySet) return;
    const dQty = typeof dosageQty === 'number' && dosageQty > 0 ? dosageQty : 1;
    const t = computeAutoThreshold(dQty, formData.times);
    setThresholdQty(t);
    setFormData(p => ({ ...p, lowStockThreshold: t }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dosageQty, formData.times.length, thresholdManuallySet]);

  const handleSave = async () => {
    if (isSaving) return;
    setSaveError('');
    
    if (!targetPatientId) {
      setSaveError("Errore identificazione paziente. Riprova.");
      return;
    }

    if (isCaregiver) {
      const { connections } = usePharmaviaStore.getState();
      const conn = connections.find(c => String(c.caregiverId) === String(currentUser?.id) && String(c.patientId) === String(targetPatientId));
      if (!conn?.permissions.edit) {
        setSaveError("Non hai il permesso di gestire la terapia per questo paziente.");
        return;
      }
    }

    setIsSaving(true);
    try {
      const finalMedData = { 
        ...formData, 
        patientId: targetPatientId,
        addedBy: currentUser?.id || formData.addedBy,
        // Normalise fields that may hold an empty string while the user is typing
        dosage: `${typeof dosageQty === 'number' && dosageQty > 0 ? dosageQty : 1} ${dosageUnit}`,
        lowStockThreshold: typeof thresholdQty === 'number' && thresholdQty >= 1 ? thresholdQty : 1,
        reminderMinutesBefore,
      };

      if (editMedicationId) {
        await updateMedication(editMedicationId, finalMedData);
      } else {
        await addMedication(finalMedData);
      }
      onClose();
    } catch (e: any) {
      console.error("Save attempt failed");
      setSaveError(e.message || "Impossibile salvare la terapia. Riprova.");
      setIsSaving(false);
    }
  };

  const toggleDay = (day: string) => {
    setFormData(prev => {
      const currentDays = prev.days || [];
      const nextDays = currentDays.includes(day)
        ? currentDays.filter(d => d !== day)
        : [...currentDays, day];
      return { ...prev, days: nextDays, frequency: nextDays.length === 7 ? 'daily' : 'custom' };
    });
  };

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-[#02140d]' : 'bg-white shadow-sm';
  const borderColor = settings.isDarkMode ? 'border-[#082b1d]' : 'border-slate-200';
  const modalBg = settings.isDarkMode ? 'bg-[#041a11]' : 'bg-[#f8fafc]';

  return (
    <div className={`h-full flex flex-col animate-in slide-in-from-bottom duration-500 ${modalBg}`}>
      <header className="flex justify-between items-center px-6 py-5 shrink-0">
        <div>
          <h1 className={`text-2xl font-black tracking-tight ${textColor} leading-none`}>Configura</h1>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mt-1.5">STEP {step} DI 2</p>
        </div>
        <button onClick={onClose} className={`p-3 rounded-xl active:scale-90 transition-all ${settings.isDarkMode ? 'bg-[#082b1d] text-emerald-500' : 'bg-slate-100 text-slate-400'}`}><X size={22} strokeWidth={3} /></button>
      </header>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-6 pb-4">
        {saveError && (
          <div className="mb-4 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-500 text-[10px] font-black uppercase text-center animate-pulse">
            {saveError}
          </div>
        )}

        {step === 1 ? (
          <div className="space-y-5">
            {/* Medication name */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Nome Farmaco</label>
              <input 
                type="text" 
                value={formData.name} 
                onChange={e => setFormData({...formData, name: e.target.value})} 
                placeholder="Es: Paracetamolo, Aspirina..." 
                className={`w-full p-4 rounded-xl border-2 font-black text-base outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`} 
              />
            </div>

            {/* Dosage — direct number input + unit dropdown */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Dosaggio per Assunzione</label>
              <div className="flex gap-3 items-stretch">
                {/* Number input — type="text"+inputMode="decimal" so iOS shows the
                    decimal keyboard AND accepts comma as the decimal separator
                    (Italian locale). parseFloat handles both "," and "."  */}
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9,\.]*"
                  value={dosageQtyStr}
                  placeholder="1"
                  onChange={e => {
                    const raw = e.target.value;
                    setDosageQtyStr(raw);
                    if (raw === '') { setDosageQty(''); return; }
                    // Normalize Italian comma decimal separator (1,5 → 1.5)
                    const n = parseFloat(raw.replace(',', '.'));
                    if (!isNaN(n) && n > 0) { setDosageQty(n); syncDosage(n, dosageUnit); }
                    else { setDosageQty(''); }
                  }}
                  className={`w-28 text-center p-4 rounded-xl border-2 text-2xl font-black outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`}
                />
                {/* Unit dropdown */}
                <select
                  value={dosageUnit}
                  onChange={e => {
                    const unit = e.target.value;
                    setDosageUnit(unit);
                    syncDosage(typeof dosageQty === 'number' ? dosageQty : 1, unit);
                  }}
                  className={`flex-1 p-4 rounded-xl border-2 font-bold text-sm outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`}
                >
                  <option value="compressa">Compressa / Pillola</option>
                  <option value="capsule">Capsule</option>
                  <option value="gocce">Gocce</option>
                  <option value="ml">ml</option>
                  <option value="mg">mg</option>
                  <option value="UI">UI (Unità Int.)</option>
                  <option value="bustine">Bustine</option>
                  <option value="cerotto">Cerotto</option>
                  <option value="spray">Spray</option>
                </select>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Note (opzionale)</label>
              <textarea
                value={formData.instructions}
                onChange={e => setFormData({...formData, instructions: e.target.value})}
                placeholder="Note per l'assunzione..."
                rows={3}
                className={`w-full p-4 rounded-xl border-2 font-bold text-sm outline-none focus:border-emerald-500 transition-all resize-none ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`}
              />
            </div>

            {/* Hub partner toggle */}
            {isHubPatient && userHub && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, preferredPharmacyId: formData.preferredPharmacyId ? '' : userHubId! })}
                className={`w-full p-4 rounded-xl border-2 flex items-center justify-between transition-all ${formData.preferredPharmacyId ? 'bg-emerald-500/10 border-emerald-500' : settings.isDarkMode ? 'bg-[#02140d] border-[#082b1d] opacity-50' : 'bg-slate-50 border-slate-200 opacity-50'}`}
              >
                <div className="flex items-center space-x-3">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${formData.preferredPharmacyId ? 'bg-emerald-500 text-white' : 'bg-emerald-950 text-emerald-500/30'}`}><ShoppingBag size={16} /></div>
                  <span className={`font-black text-sm ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Partner: {userHub.name}</span>
                </div>
                <Check size={16} className={formData.preferredPharmacyId ? 'text-emerald-500' : 'text-transparent'} strokeWidth={4} />
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6 animate-in slide-in-from-right duration-300">
            {/* Days */}
            <div className="space-y-3">
               <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Giorni di Assunzione</label>
               <div className="flex justify-between gap-1">
                  {DAYS_OF_WEEK.map(day => {
                    const isSelected = formData.days?.includes(day);
                    return (
                      <button 
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`flex-1 h-10 rounded-xl font-black text-[10px] uppercase transition-all flex items-center justify-center border ${isSelected ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm' : settings.isDarkMode ? 'bg-[#02140d] text-emerald-500/30 border-[#082b1d]' : 'bg-slate-50 text-slate-400 border-slate-200'}`}
                      >
                        {day.charAt(0)}
                      </button>
                    );
                  })}
               </div>
            </div>

            {/* Times */}
            <div className="space-y-3">
              <div className="flex justify-between items-center px-1">
                <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60">Orari di Assunzione</label>
                <button type="button" onClick={() => setFormData(prev => ({ ...prev, times: [...prev.times, '08:00'] }))} className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl border border-emerald-500/20 active:scale-90 transition-all"><Plus size={15} strokeWidth={4} /></button>
              </div>
              <div className="space-y-2">
                {formData.times.map((t, i) => (
                  <div key={i} className={`flex items-center space-x-3 p-4 rounded-xl border-2 ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d]' : 'border-slate-200 bg-white'} shadow-sm`}>
                    <Clock size={18} className="text-emerald-500 opacity-30 shrink-0" />
                    <input type="time" value={t} onChange={e => { const nt = [...formData.times]; nt[i] = e.target.value; setFormData({...formData, times: nt}); }} className={`flex-1 bg-transparent text-2xl font-black outline-none ${textColor}`} />
                    <button type="button" onClick={() => setFormData(prev => ({ ...prev, times: prev.times.filter((_, idx) => idx !== i) }))} className="p-2 text-rose-500/30 hover:text-rose-500 active:scale-90 transition-all"><Trash2 size={18} /></button>
                  </div>
                ))}
              </div>
            </div>

            {/* Reminder lead time — placed first so it's always visible ────── */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Promemoria Anticipato</label>
              <div className="flex flex-wrap gap-2">
                {([5,10,15,30,60] as const).map(mins => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      const next = reminderMinutesBefore === mins ? 0 : mins;
                      setReminderMinutesBefore(next);
                      setFormData(p => ({ ...p, reminderMinutesBefore: next }));
                    }}
                    className={`px-4 py-2 rounded-xl text-[11px] font-black transition-all border ${
                      reminderMinutesBefore === mins
                        ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm'
                        : settings.isDarkMode ? 'bg-[#02140d] text-emerald-500/60 border-[#082b1d]' : 'bg-white text-slate-500 border-slate-200'
                    }`}
                  >
                    {mins === 60 ? '1 ora prima' : `${mins} min prima`}
                  </button>
                ))}
              </div>
              <p className={`text-[10px] font-medium px-1 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {reminderMinutesBefore === 0
                  ? "Nessun promemoria anticipato — riceverai solo la notifica all'orario esatto"
                  : `Promemoria anticipato ${reminderMinutesBefore === 60 ? '1 ora' : `${reminderMinutesBefore} minuti`} prima, più la notifica all'orario esatto`}
              </p>
            </div>

            {/* Stock + Low-stock threshold — side by side so the whole step fits without scrolling */}
            <div className="grid grid-cols-2 gap-3">
              {/* Stock */}
              <div className="space-y-1.5">
                <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Scorta (Unità)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={stockQty}
                  placeholder="0"
                  onChange={e => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setStockQty('');
                      setFormData(p => ({ ...p, totalDoses: 0, remainingDoses: 0 }));
                      return;
                    }
                    const n = parseInt(raw, 10);
                    if (!isNaN(n) && n >= 0) {
                      setStockQty(n);
                      setFormData(p => ({ ...p, totalDoses: n, remainingDoses: n }));
                    }
                  }}
                  className={`w-full text-center p-3 rounded-xl border-2 text-2xl font-black outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`}
                />
                <p className={`text-[9px] font-medium px-1 leading-tight ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  {(() => {
                    const dQty = typeof dosageQty === 'number' && dosageQty > 0 ? dosageQty : 0;
                    const total = typeof stockQty === 'number' ? stockQty : 0;
                    const perDay = Math.max(1, formData.times.length) * dQty;
                    const days = perDay > 0 && total > 0 ? Math.floor(total / perDay) : null;
                    return days !== null ? `~${days} giorni` : 'Unità in casa';
                  })()}
                </p>
              </div>
              {/* Low-stock threshold */}
              <div className="space-y-1.5">
                <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Avviso Scorta</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={thresholdQty}
                  placeholder="1"
                  onChange={e => {
                    const raw = e.target.value;
                    if (raw === '') { setThresholdQty(''); setThresholdManuallySet(true); return; }
                    const n = parseInt(raw, 10);
                    if (!isNaN(n) && n >= 1) {
                      setThresholdQty(n);
                      setThresholdManuallySet(true);
                      setFormData(p => ({ ...p, lowStockThreshold: n }));
                    }
                  }}
                  className={`w-full text-center p-3 rounded-xl border-2 text-2xl font-black outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-amber-500/20 bg-amber-500/5 text-amber-400' : 'border-amber-200 bg-amber-50 text-amber-700'}`}
                />
                <p className={`text-[9px] font-medium px-1 leading-tight ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  {(() => {
                    const dQty = typeof dosageQty === 'number' && dosageQty > 0 ? dosageQty : 0;
                    const thr = typeof thresholdQty === 'number' ? thresholdQty : 0;
                    const perDay = Math.max(1, formData.times.length) * dQty;
                    const days = perDay > 0 && thr > 0 ? Math.ceil(thr / perDay) : null;
                    return days !== null
                      ? `Avviso ~${days} gg${thresholdManuallySet ? '' : ' (auto)'}`
                      : 'Sotto quante unità';
                  })()}
                </p>
              </div>
            </div>

          </div>
        )}
      </div>

      {/* Sticky bottom CTA — always visible, never scrolls away */}
      <div className={`px-6 pt-4 pb-6 shrink-0 border-t ${settings.isDarkMode ? 'border-[#082b1d]' : 'border-slate-100'}`}>
        {step === 1 ? (
          <button
            type="button"
            disabled={!formData.name || typeof dosageQty !== 'number' || dosageQty <= 0}
            onClick={() => setStep(2)}
            className="w-full py-5 bg-emerald-500 text-white rounded-xl font-black text-base flex items-center justify-center space-x-3 shadow-lg shadow-emerald-500/20 active:scale-95 disabled:opacity-30 transition-all"
          >
            <span>Continua</span><ChevronRight size={20} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || formData.days?.length === 0}
            className={`w-full py-5 rounded-xl font-black text-base shadow-lg active:scale-95 disabled:opacity-30 transition-all flex items-center justify-center space-x-3 ${settings.isDarkMode ? 'bg-emerald-50 text-emerald-500' : 'bg-emerald-500 text-white shadow-emerald-500/20'}`}
          >
            {isSaving && <Loader2 className="animate-spin" size={22} />}
            <span>{isSaving ? 'Salvataggio...' : 'Salva Terapia'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default AddMedication;
