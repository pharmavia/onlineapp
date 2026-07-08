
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
    remainingDoses: 30, 
    totalDoses: 30, 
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
      }
    } else {
      setFormData(prev => ({ 
        ...prev, 
        patientId: targetPatientId || '', 
        addedBy: currentUser?.id || '',
        preferredPharmacyId: isHubPatient ? userHubId || '' : '' 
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
    <div className={`h-full flex flex-col pb-12 animate-in slide-in-from-bottom duration-500 ${modalBg}`}>
      <header className="flex justify-between items-center p-8">
        <div>
          <h1 className={`text-3xl font-black tracking-tight ${textColor} leading-none`}>Configura</h1>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mt-2">STEP {step} DI 2</p>
        </div>
        <button onClick={onClose} className={`p-3 rounded-md active:scale-90 transition-all ${settings.isDarkMode ? 'bg-[#082b1d] text-emerald-500' : 'bg-slate-100 text-slate-400'}`}><X size={24} strokeWidth={3} /></button>
      </header>

      <div className="flex-1 space-y-8 overflow-y-auto no-scrollbar px-8">
        {saveError && (
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-md text-red-500 text-[10px] font-black uppercase text-center animate-pulse">
            {saveError}
          </div>
        )}

        {step === 1 ? (
          <div className="space-y-6">
            <div className="space-y-3 relative">
              <div className="flex justify-between items-center px-1">
                <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/50">Nome Farmaco</label>
              </div>
              <div className="relative">
                <input 
                  type="text" 
                  value={formData.name} 
                  onChange={e => setFormData({...formData, name: e.target.value})} 
                  placeholder="Scrivi qui..." 
                  className={`w-full p-5 rounded-md border-2 font-black text-lg outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`} 
                />
              </div>
              <div className="grid grid-cols-1 gap-5">
                <div className="space-y-2">
                   <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/50 px-1">Dosaggio per Assunzione</label>
                   <div className="flex gap-3">
                     <input
                       type="number"
                       min="0.25"
                       step="0.25"
                       value={formData.dosage.replace(/[^0-9.]/g, '') || ''}
                       onChange={e => {
                         const num = e.target.value;
                         const unit = formData.dosage.replace(/[0-9.]+\s*/, '').trim() || 'compressa';
                         setFormData({ ...formData, dosage: num ? `${num} ${unit}` : '' });
                       }}
                       placeholder="1"
                       className={`w-24 p-5 rounded-md border-2 font-black text-xl text-center outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`}
                     />
                     <select
                       value={formData.dosage.replace(/[0-9.]+\s*/, '').trim() || 'compressa'}
                       onChange={e => {
                         const num = formData.dosage.replace(/[^0-9.]/g, '') || '1';
                         setFormData({ ...formData, dosage: `${num} ${e.target.value}` });
                       }}
                       className={`flex-1 p-5 rounded-md border-2 font-bold text-sm outline-none focus:border-emerald-500 transition-all ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`}
                     >
                       <option value="compressa">Compressa / Pillola</option>
                       <option value="capsule">Capsule</option>
                       <option value="gocce">Gocce</option>
                       <option value="ml">ml</option>
                       <option value="mg">mg</option>
                       <option value="UI">UI (Unità Internazionali)</option>
                       <option value="bustine">Bustine</option>
                       <option value="cerotto">Cerotto</option>
                       <option value="spray">Spray</option>
                     </select>
                   </div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/50">Note</label>
                  </div>
                  <textarea value={formData.instructions} onChange={e => setFormData({...formData, instructions: e.target.value})} placeholder="Note per l'assunzione..." className={`w-full p-5 rounded-md border-2 font-bold text-sm outline-none focus:border-emerald-500 transition-all min-h-[120px] resize-none ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
                </div>
              </div>
            </div>

            {isHubPatient && userHub && (
              <button onClick={() => setFormData({ ...formData, preferredPharmacyId: formData.preferredPharmacyId ? '' : userHubId! })} className={`w-full p-5 rounded-md border-2 flex items-center justify-between transition-all ${formData.preferredPharmacyId ? 'bg-emerald-500/10 border-emerald-500' : settings.isDarkMode ? 'bg-[#02140d] border-[#082b1d] opacity-40' : 'bg-slate-50 border-slate-200 opacity-40'}`}>
                <div className="flex items-center space-x-4">
                  <div className={`w-10 h-10 rounded-md flex items-center justify-center ${formData.preferredPharmacyId ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'bg-emerald-950 text-emerald-500/30'}`}><ShoppingBag size={18} /></div>
                  <div className="text-left"><h4 className={`font-black text-xs leading-none ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Partner: {userHub.name}</h4></div>
                </div>
                <Check size={16} className={formData.preferredPharmacyId ? 'text-emerald-500' : 'text-transparent'} strokeWidth={4} />
              </button>
            )}

            <button disabled={!formData.name || !formData.dosage} onClick={() => setStep(2)} className="w-full py-6 bg-emerald-500 text-white rounded-md font-black text-lg flex items-center justify-center space-x-3 shadow-xl active:scale-95 disabled:opacity-20 transition-all">
              <span>Continua</span><ChevronRight size={20} />
            </button>
          </div>
        ) : (
          <div className="space-y-8 animate-in slide-in-from-right duration-300">
            <div className="space-y-4">
               <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/50 px-1">Giorni di Assunzione</label>
               <div className="flex justify-between">
                  {DAYS_OF_WEEK.map(day => {
                    const isSelected = formData.days?.includes(day);
                    return (
                      <button 
                        key={day}
                        onClick={() => toggleDay(day)}
                        className={`w-10 h-10 rounded-md font-black text-[10px] uppercase transition-all flex items-center justify-center border ${isSelected ? 'bg-emerald-500 text-white border-emerald-400' : settings.isDarkMode ? 'bg-[#02140d] text-emerald-500/30 border-[#082b1d]' : 'bg-slate-50 text-slate-400 border-slate-200'}`}
                      >
                        {day.charAt(0)}
                      </button>
                    );
                  })}
               </div>
            </div>

            <div className="space-y-4">
              <div className="flex justify-between items-center px-1">
                <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/50">Orari di Assunzione</label>
                <button onClick={() => setFormData(prev => ({ ...prev, times: [...prev.times, '08:00'] }))} className="p-3 bg-emerald-500/10 text-emerald-500 rounded-md border border-emerald-500/20 active:scale-90 transition-all"><Plus size={16} strokeWidth={4} /></button>
              </div>
              <div className="space-y-3">
                {formData.times.map((t, i) => (
                  <div key={i} className={`flex items-center space-x-4 p-5 rounded-md border-2 ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d]' : 'border-slate-200 bg-white'} shadow-sm`}>
                    <Clock size={20} className="text-emerald-500 opacity-20" />
                    <input type="time" value={t} onChange={e => { const nt = [...formData.times]; nt[i] = e.target.value; setFormData({...formData, times: nt}); }} className={`flex-1 bg-transparent text-3xl font-black outline-none ${textColor}`} />
                    <button onClick={() => setFormData(prev => ({ ...prev, times: prev.times.filter((_, idx) => idx !== i) }))} className="p-2 text-rose-500/40 hover:text-rose-500 active:scale-90 transition-all"><Trash2 size={20} /></button>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4 text-center">
              <label className="text-[9px] font-black uppercase tracking-widest text-emerald-500/50 block">Scorta Iniziale (Unità)</label>
              <input type="number" value={formData.totalDoses} onChange={e => setFormData({...formData, totalDoses: Number(e.target.value), remainingDoses: Number(e.target.value)})} className={`w-full p-6 rounded-md border-2 font-black text-4xl text-center outline-none focus:border-emerald-500 shadow-inner ${settings.isDarkMode ? 'border-[#082b1d] bg-[#02140d] text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
            </div>
            <button onClick={handleSave} disabled={isSaving || formData.days?.length === 0} className={`w-full py-7 rounded-md font-black text-xl shadow-2xl active:scale-95 disabled:opacity-30 transition-all flex items-center justify-center space-x-3 ${settings.isDarkMode ? 'bg-emerald-50 text-emerald-500' : 'bg-emerald-500 text-white'}`}>
              {isSaving && <Loader2 className="animate-spin" size={24} />}
              <span>{isSaving ? 'Salvataggio...' : 'Salva Terapia'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AddMedication;
