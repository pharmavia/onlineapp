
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
  const [dosageQty, setDosageQty] = useState(1);
  const [dosageUnit, setDosageUnit] = useState('compressa');
  // Stock stepper — no keyboard
  const [stockQty, setStockQty] = useState(0);
  const [thresholdQty, setThresholdQty] = useState(5);

  const syncDosage = (qty: number, unit: string) => {
    setFormData(prev => ({ ...prev, dosage: `${qty} ${unit}` }));
  };
  const incDosage = () => { const n = Math.min(dosageQty + 0.5, 20); setDosageQty(n); syncDosage(n, dosageUnit); };
  const decDosage = () => { const n = Math.max(dosageQty - 0.5, 0.5); setDosageQty(n); syncDosage(n, dosageUnit); };

  const incStock = () => { const n = stockQty + 1; setStockQty(n); setFormData(p => ({ ...p, totalDoses: n, remainingDoses: n })); };
  const decStock = () => { const n = Math.max(stockQty - 1, 0); setStockQty(n); setFormData(p => ({ ...p, totalDoses: n, remainingDoses: n })); };
  const incThreshold = () => { const n = thresholdQty + 1; setThresholdQty(n); setFormData(p => ({ ...p, lowStockThreshold: n })); };
  const decThreshold = () => { const n = Math.max(thresholdQty - 1, 1); setThresholdQty(n); setFormData(p => ({ ...p, lowStockThreshold: n })); };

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
        setFormData({ ...rest, patientId: targetPatientId });
        // Seed all steppers from existing values
        const parts = (rest.dosage || '1 compressa').split(' ');
        const qty = parseFloat(parts[0]) || 1;
        const unit = parts.slice(1).join(' ') || 'compressa';
        setDosageQty(qty);
        setDosageUnit(unit);
        setStockQty(rest.remainingDoses ?? 0);
        setThresholdQty(rest.lowStockThreshold ?? 5);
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
        addedBy: currentUser?.id || formData.addedBy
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

            {/* Dosage — stepper + unit, NO keyboard */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Dosaggio per Assunzione</label>
              <div className="flex gap-3 items-stretch">
                {/* Stepper — no text input, no keyboard */}
                <div className={`flex items-center rounded-xl border-2 overflow-hidden shrink-0 ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d]' : 'border-slate-200 bg-white'}`}>
                  <button
                    type="button"
                    onPointerDown={e => { e.preventDefault(); decDosage(); }}
                    className={`w-11 h-full flex items-center justify-center text-xl font-black transition-colors active:bg-emerald-500/10 select-none ${settings.isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}
                  >−</button>
                  <div className={`w-14 text-center py-4 text-xl font-black border-x-2 ${settings.isDarkMode ? 'border-[#082b1d] text-white' : 'border-slate-200 text-slate-900'}`}>
                    {dosageQty % 1 === 0 ? dosageQty : dosageQty.toFixed(1)}
                  </div>
                  <button
                    type="button"
                    onPointerDown={e => { e.preventDefault(); incDosage(); }}
                    className={`w-11 h-full flex items-center justify-center text-xl font-black transition-colors active:bg-emerald-500/10 select-none ${settings.isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}
                  >+</button>
                </div>
                {/* Unit dropdown */}
                <select
                  value={dosageUnit}
                  onChange={e => { setDosageUnit(e.target.value); syncDosage(dosageQty, e.target.value); }}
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

            {/* Stock stepper */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Scorta Disponibile (Unità)</label>
              <div className={`flex items-center rounded-xl border-2 overflow-hidden ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d]' : 'border-slate-200 bg-white'}`}>
                <button
                  type="button"
                  onPointerDown={e => { e.preventDefault(); decStock(); }}
                  className={`w-14 py-4 flex items-center justify-center text-xl font-black active:bg-emerald-500/10 select-none ${settings.isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}
                >−</button>
                <div className={`flex-1 text-center py-4 text-3xl font-black border-x-2 ${settings.isDarkMode ? 'border-[#082b1d] text-white' : 'border-slate-200 text-slate-900'}`}>
                  {stockQty}
                </div>
                <button
                  type="button"
                  onPointerDown={e => { e.preventDefault(); incStock(); }}
                  className={`w-14 py-4 flex items-center justify-center text-xl font-black active:bg-emerald-500/10 select-none ${settings.isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}
                >+</button>
              </div>
              <p className={`text-[10px] font-medium px-1 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Quante unità hai adesso in casa</p>
            </div>

            {/* Low-stock threshold stepper */}
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/60 px-1">Notifica Scorta Bassa Sotto</label>
              <div className={`flex items-center rounded-xl border-2 overflow-hidden ${settings.isDarkMode ? 'border-amber-500/20 bg-amber-500/5' : 'border-amber-200 bg-amber-50'}`}>
                <button
                  type="button"
                  onPointerDown={e => { e.preventDefault(); decThreshold(); }}
                  className={`w-14 py-4 flex items-center justify-center text-xl font-black active:bg-amber-500/20 select-none ${settings.isDarkMode ? 'text-amber-400' : 'text-amber-600'}`}
                >−</button>
                <div className={`flex-1 text-center py-4 text-3xl font-black border-x-2 ${settings.isDarkMode ? 'border-amber-500/20 text-amber-400' : 'border-amber-200 text-amber-700'}`}>
                  {thresholdQty}
                </div>
                <button
                  type="button"
                  onPointerDown={e => { e.preventDefault(); incThreshold(); }}
                  className={`w-14 py-4 flex items-center justify-center text-xl font-black active:bg-amber-500/20 select-none ${settings.isDarkMode ? 'text-amber-400' : 'text-amber-600'}`}
                >+</button>
              </div>
              <p className={`text-[10px] font-medium px-1 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Ricevi una notifica quando la scorta scende sotto questa soglia</p>
            </div>
          </div>
        )}
      </div>

      {/* Sticky bottom CTA — always visible, never scrolls away */}
      <div className={`px-6 pt-4 pb-6 shrink-0 border-t ${settings.isDarkMode ? 'border-[#082b1d]' : 'border-slate-100'}`}>
        {step === 1 ? (
          <button
            type="button"
            disabled={!formData.name || !formData.dosage}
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
