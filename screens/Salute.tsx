
import React, { useState, useMemo, useRef } from 'react';
import { 
  Heart, Droplets, Scale, Thermometer, X, Users, 
  ChevronRight, Plus, Activity, CalendarCheck, Filter, ChevronDown, Check, ArrowLeft, ShieldAlert
} from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { VitalType, UserRole, DoseStatus } from '../types';
// Fix: removed missing 'subDays' export from date-fns
import { format, isSameDay, addDays } from 'date-fns';
import { GLOSSARY } from '../data/glossary';
import { generateHealthReport } from '../services/reportService';
import { Download, Loader2 } from 'lucide-react';

interface SaluteProps {
  onBack?: () => void;
}

const Salute: React.FC<SaluteProps> = ({ onBack }) => {
  const { 
    vitals, addVital, settings, currentUser, activePatientId, 
    connections, setActivePatient, registeredUsers, doses, medications,
    activeVitalType, setActiveVitalType, setToast
  } = usePharmaviaStore();
  
  const lang = settings.language === 'EN' ? 'EN' : 'IT';
  const g = GLOSSARY[lang];

  const [reportMode, setReportMode] = useState<'VITALS' | 'ADHERENCE'>('VITALS');
  const [selectedMedId, setSelectedMedId] = useState<string>('all');
  const [reportPeriod, setReportPeriod] = useState<7 | 14 | 30 | 60 | 90>(30);
  const [selectedVitalTypes, setSelectedVitalTypes] = useState<Set<VitalType>>(
    new Set([VitalType.PRESSURE, VitalType.GLUCOSE, VitalType.WEIGHT, VitalType.TEMP])
  );
  const [showInput, setShowInput] = useState(false);
  const [showMedFilter, setShowMedFilter] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [systolicValue, setSystolicValue] = useState('');
  const [diastolicValue, setDiastolicValue] = useState('');
  // Tracks double-tap on a vital tile to open the add-value modal directly
  const doubleTapRef = useRef<{ time: number; typeId: VitalType | null }>({ time: 0, typeId: null });
  // Guard: prevents double-submission when onMouseDown + onClick both fire on the save button
  const savingRef = useRef(false);
  const [isExporting, setIsExporting] = useState(false);

  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'IT' ? 'it-IT' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;
  const targetPatientId = isCaregiver ? activePatientId : currentUser?.id;

  const connection = isCaregiver && targetPatientId 
    ? connections.find(c => String(c.caregiverId) === String(currentUser?.id) && String(c.patientId) === String(targetPatientId))
    : null;

  const hasViewPermission = !isCaregiver || connection?.permissions.view;
  const canEdit = !isCaregiver || connection?.permissions.edit;

  const getLatestValue = (type: VitalType) => {
    const typeVitals = vitals
      .filter(v => v.type === type && v.patientId === targetPatientId)
      .sort((a, b) => b.timestamp - a.timestamp);
    return typeVitals.length > 0 ? typeVitals[0] : null;
  };

  const handleAdd = async () => {
    if (savingRef.current) return;          // block double-tap
    if (!targetPatientId) return;
    if (isCaregiver && !connection?.permissions.edit) {
      setToast("Non hai il permesso di aggiungere dati", "error");
      return;
    }
    const isPressure = activeVitalType === VitalType.PRESSURE;
    if (isPressure ? (!systolicValue || !diastolicValue) : !inputValue) return;

    savingRef.current = true;
    const unitMap: Record<VitalType, string> = {
      // Encode diastolic in the unit string so we can display 120/80 without a schema change
      [VitalType.PRESSURE]: `MMHG/${diastolicValue}`,
      [VitalType.GLUCOSE]: 'MG/DL',
      [VitalType.WEIGHT]: 'KG',
      [VitalType.TEMP]: '°C'
    };
    try {
      await addVital({
        patientId: targetPatientId,
        type: activeVitalType,
        // Normalize comma decimal separator (Italian locale) before parsing
        value: parseFloat((isPressure ? systolicValue : inputValue).replace(',', '.')),
        unit: unitMap[activeVitalType]
      });
      setInputValue('');
      setSystolicValue('');
      setDiastolicValue('');
      setShowInput(false);
    } finally {
      savingRef.current = false;
    }
  };

  // Single tap → select tile; double tap → open add-value modal
  const handleTileInteraction = (typeId: VitalType) => {
    const now = Date.now();
    const prev = doubleTapRef.current;
    if (now - prev.time < 300 && prev.typeId === typeId && canEdit) {
      setActiveVitalType(typeId);
      setShowInput(true);
      doubleTapRef.current = { time: 0, typeId: null };
    } else {
      setActiveVitalType(typeId);
      doubleTapRef.current = { time: now, typeId };
    }
  };

  const handleBack = () => {
    // Go back to the patient's Oggi view (not the caregiver hub patient list)
    (window as any).navigateTo?.('oggi');
  };

  const handleExportPDF = async () => {
    if (!targetPatientId) return;
    const patient = registeredUsers.find(u => u.id === targetPatientId);
    if (!patient) return;

    setIsExporting(true);
    try {
      await generateHealthReport({
        patient,
        vitals,
        medications,
        doses
      }, reportPeriod, Array.from(selectedVitalTypes), selectedMedId);
    } catch (error) {
      console.error('Error generating PDF:', error);
      setToast('Errore durante la generazione del PDF', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const types = [
    { id: VitalType.PRESSURE, label: g.pressure, icon: Heart, color: 'text-emerald-500', bgColor: 'bg-emerald-500/10' },
    { id: VitalType.GLUCOSE, label: g.glucose, icon: Droplets, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
    { id: VitalType.WEIGHT, label: g.weight, icon: Scale, color: 'text-indigo-500', bgColor: 'bg-indigo-500/10' },
    { id: VitalType.TEMP, label: g.temperature, icon: Thermometer, color: 'text-rose-500', bgColor: 'bg-rose-500/10' },
  ];

  const currentTypeData = types.find(t => t.id === activeVitalType)!;

  const patientMeds = medications.filter(m => m.patientId === targetPatientId);
  const selectedMedName = selectedMedId === 'all' ? (lang === 'EN' ? 'All Therapies' : 'Tutta la Terapia') : patientMeds.find(m => m.id === selectedMedId)?.name || 'Farmaco';

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-slate-900/40' : 'bg-white';
  const borderColor = settings.isDarkMode ? 'border-emerald-500/10' : 'border-slate-200';

  if (isCaregiver && !targetPatientId) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-10 text-center space-y-8 animate-in fade-in duration-700">
        <div className="w-24 h-24 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-500 shadow-inner">
          <Users size={48} strokeWidth={1.5} />
        </div>
        <div className="space-y-2">
          <h2 className={`text-xl font-black tracking-tight ${textColor}`}>Seleziona Paziente</h2>
          <p className="text-xs font-medium opacity-40 leading-relaxed">Scegli un paziente per visualizzare i report clinici e l'aderenza.</p>
        </div>
        <div className="w-full space-y-3">
          {connections.filter(c => c.caregiverId === currentUser?.id).map(c => (
             <button 
               key={c.patientId} 
               onClick={() => setActivePatient(c.patientId)} 
               className={`w-full p-5 rounded-3xl border ${cardBg} ${borderColor} flex items-center justify-between font-black text-sm ${textColor} active:scale-[0.98] transition-all hover:border-emerald-500/50 shadow-sm`}
             >
               <div className="flex items-center space-x-4">
                 <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-black">{c.patientName.charAt(0)}</div>
                 <span>{c.patientName}</span>
               </div>
               <ChevronRight size={18} className="text-emerald-500" />
             </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-500 max-w-md mx-auto px-1" onClick={(e) => {
      if (settings.ttsEnabled) {
        const target = e.target as HTMLElement;
        const text = target.innerText || target.getAttribute('aria-label');
        if (text) speak(text);
      }
    }}>
      <header className="flex justify-between items-center px-1">
        <div className="flex items-center space-x-3 flex-1">
          {isCaregiver && (
            <button onClick={handleBack} className={`p-3 rounded-2xl text-emerald-500 active:scale-90 transition-all ${settings.isDarkMode ? 'bg-emerald-500/10' : 'bg-slate-100'}`}>
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <h1 className={`text-2xl font-black tracking-tight ${textColor} leading-none`}>{g.vitals_report}</h1>
            <p className="text-[9px] font-black uppercase text-emerald-500 tracking-[0.2em] mt-1 opacity-60">Analisi Clinica</p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
            <button 
              onClick={handleExportPDF} 
              disabled={isExporting}
              className={`p-2.5 rounded-xl transition-all flex items-center justify-center ${settings.isDarkMode ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-100 text-slate-600'} active:scale-90 disabled:opacity-50`}
              title="Esporta PDF"
            >
              {isExporting ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
            </button>
            <div className={`flex p-1 rounded-2xl border ${settings.isDarkMode ? 'bg-slate-900/40 border-emerald-500/10' : 'bg-slate-100 border-slate-200'}`}>
              <button 
                onClick={() => setReportMode('VITALS')} 
                className={`p-2.5 rounded-xl transition-all ${reportMode === 'VITALS' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-emerald-500/40'}`}
              >
                <Activity size={18} />
              </button>
              <button 
                onClick={() => setReportMode('ADHERENCE')} 
                className={`p-2.5 rounded-xl transition-all ${reportMode === 'ADHERENCE' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-emerald-500/40'}`}
              >
                <CalendarCheck size={18} />
              </button>
            </div>
            {reportMode === 'VITALS' && canEdit && (
              <button onClick={() => setShowInput(true)} className="w-11 h-11 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20 active:scale-90 transition-all">
                <Plus size={22} strokeWidth={3} />
              </button>
            )}
        </div>
      </header>

      {/* Period + Vital selector — controls what goes into the PDF report */}
      <div className="space-y-2 px-1">
        {/* Period chips */}
        <div className="flex items-center space-x-2">
          <span className={`text-[9px] font-black uppercase tracking-widest opacity-40 ${textColor} w-14 shrink-0`}>Periodo</span>
          <div className="flex items-center space-x-1.5">
            {([7, 14, 30, 60, 90] as const).map(p => (
              <button
                key={p}
                onClick={() => setReportPeriod(p)}
                className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest transition-all active:scale-95 ${
                  reportPeriod === p
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                    : settings.isDarkMode ? 'bg-white/5 text-white/40' : 'bg-slate-100 text-slate-400'
                }`}
              >
                {p}g
              </button>
            ))}
          </div>
        </div>
        {/* Vital type chips */}
        <div className="flex items-center space-x-2">
          <span className={`text-[9px] font-black uppercase tracking-widest opacity-40 ${textColor} w-14 shrink-0`}>Vitali</span>
          <div className="flex items-center space-x-1.5 flex-wrap gap-y-1.5">
            {[
              { id: VitalType.PRESSURE, label: 'Pressione' },
              { id: VitalType.GLUCOSE,  label: 'Glicemia' },
              { id: VitalType.WEIGHT,   label: 'Peso' },
              { id: VitalType.TEMP,     label: 'Temperatura' },
            ].map(vt => {
              const active = selectedVitalTypes.has(vt.id);
              return (
                <button
                  key={vt.id}
                  onClick={() => {
                    const next = new Set(selectedVitalTypes);
                    if (active) next.delete(vt.id); else next.add(vt.id);
                    setSelectedVitalTypes(next);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[9px] font-black tracking-wide transition-all active:scale-95 ${
                    active
                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                      : settings.isDarkMode ? 'bg-white/5 text-white/40' : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {vt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!hasViewPermission ? (
        <div className={`p-10 rounded-3xl border ${borderColor} ${cardBg} text-center space-y-6 shadow-xl`}>
          <div className="w-20 h-20 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldAlert size={40} />
          </div>
          <div className="space-y-2">
            <h2 className={`text-xl font-black tracking-tight ${textColor}`}>Accesso Negato</h2>
            <p className="text-xs font-medium opacity-50 leading-relaxed">
              Il paziente ha rimosso i tuoi permessi di visualizzazione. Contatta il paziente per ripristinare l'accesso.
            </p>
          </div>
          <button 
            onClick={handleBack}
            className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg active:scale-95 transition-all"
          >
            Torna alla Lista
          </button>
        </div>
      ) : (
        <>
          {reportMode === 'VITALS' ? (
        <div className="grid grid-cols-2 gap-3 px-1">
          {types.map((type) => {
            const latest = getLatestValue(type.id);
            const isActive = activeVitalType === type.id;
            return (
              <button 
                key={type.id} 
                id={type.id === VitalType.PRESSURE ? "vital-card-pressure" : undefined}
                onClick={() => handleTileInteraction(type.id)} 
                className={`p-5 rounded-3xl border text-left flex flex-col justify-between h-40 transition-all active:scale-[0.98] ${cardBg} ${isActive ? 'border-emerald-500 shadow-xl shadow-emerald-500/10' : borderColor}`}
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${isActive ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : type.bgColor + ' ' + type.color}`}>
                  <type.icon size={22} strokeWidth={isActive ? 3 : 2} />
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase opacity-40 tracking-wider mb-1">{type.label}</p>
                  <div className="flex items-baseline space-x-1">
                    <span className={`text-2xl font-black leading-none ${textColor}`}>
                      {latest
                        ? (latest.unit?.includes('/') ? `${latest.value}/${latest.unit.split('/')[1]}` : String(latest.value))
                        : '--'}
                    </span>
                    <span className="text-[10px] font-black opacity-30 uppercase">
                      {latest?.unit?.includes('/') ? latest.unit.split('/')[0] : (latest?.unit ?? '')}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="px-1 space-y-3">
          <button 
            onClick={() => setShowMedFilter(true)}
            className={`w-full p-5 rounded-3xl border ${cardBg} ${borderColor} flex items-center justify-between group active:scale-[0.98] transition-all shadow-sm`}
          >
            <div className="flex items-center space-x-4">
               <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shadow-inner"><Filter size={20} /></div>
               <div className="text-left">
                  <p className="text-[9px] font-black uppercase text-emerald-500/50 tracking-widest">Filtra Report</p>
                  <p className={`text-lg font-black ${textColor} leading-none mt-1 truncate max-w-[180px]`}>{selectedMedName}</p>
               </div>
            </div>
            <ChevronDown size={20} className="text-emerald-500 opacity-30 group-hover:opacity-100 transition-opacity" />
          </button>
        </div>
      )}

      {/* ── Vitals history list (VITALS mode) ───────────────────────────────── */}
      {reportMode === 'VITALS' && (() => {
        const recentReadings = vitals
          .filter(v => v.type === activeVitalType && v.patientId === targetPatientId)
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 15);

        const getEval = (v: { value: number; unit?: string }) => {
          if (activeVitalType === VitalType.PRESSURE) {
            const dia = parseFloat(v.unit?.split('/')[1] ?? '0');
            if (v.value < 130 && dia < 80) return { label: 'Normale', cls: 'text-emerald-500' };
            if (v.value < 140 || dia < 90) return { label: 'Alto-normale', cls: 'text-amber-500' };
            return { label: 'Elevata', cls: 'text-red-500' };
          }
          if (activeVitalType === VitalType.GLUCOSE) {
            if (v.value < 70)   return { label: 'Ipoglicemia', cls: 'text-red-500' };
            if (v.value <= 100) return { label: 'Normale', cls: 'text-emerald-500' };
            if (v.value <= 125) return { label: 'Pre-diabete', cls: 'text-amber-500' };
            return { label: 'Iperglicemia', cls: 'text-red-500' };
          }
          if (activeVitalType === VitalType.TEMP) {
            if (v.value < 36.1)  return { label: 'Ipotermia', cls: 'text-red-500' };
            if (v.value <= 37.2) return { label: 'Normale', cls: 'text-emerald-500' };
            if (v.value <= 37.5) return { label: 'Subfebbre', cls: 'text-amber-500' };
            return { label: 'Febbre', cls: 'text-red-500' };
          }
          return null;
        };

        return (
          <div className={`mx-1 rounded-3xl border ${cardBg} ${borderColor} shadow-xl overflow-hidden`}>
            <div className={`flex items-center justify-between px-5 py-4 border-b ${settings.isDarkMode ? 'border-white/5' : 'border-slate-100'}`}>
              <div>
                <h3 className={`font-black text-sm ${textColor}`}>{currentTypeData.label}</h3>
                <p className="text-[9px] opacity-40 mt-0.5">Ultime {recentReadings.length} rilevazioni · doppio tap sulla scheda per aggiungere</p>
              </div>
              {canEdit && (
                <button onClick={() => setShowInput(true)} className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl active:scale-90 transition-all">
                  <Plus size={18} />
                </button>
              )}
            </div>
            {recentReadings.length > 0 ? (
              <div className={`divide-y ${settings.isDarkMode ? 'divide-white/5' : 'divide-slate-100'}`}>
                {recentReadings.map((v, i) => {
                  const displayVal = v.unit?.includes('/')
                    ? `${v.value} / ${v.unit.split('/')[1]}`
                    : `${v.value}`;
                  const displayUnit = v.unit?.includes('/') ? v.unit.split('/')[0] : (v.unit ?? '');
                  const ev = getEval(v);
                  return (
                    <div key={v.id} className={`flex items-center justify-between px-5 py-3.5 ${i === 0 ? (settings.isDarkMode ? 'bg-emerald-500/5' : 'bg-emerald-50/60') : ''}`}>
                      <div className="space-y-0.5">
                        <p className={`text-xs font-bold ${textColor}`}>{format(new Date(v.timestamp), 'dd/MM/yyyy')}</p>
                        <p className="text-[10px] opacity-40">{format(new Date(v.timestamp), 'HH:mm')}</p>
                      </div>
                      <div className="text-right">
                        <div className="flex items-baseline space-x-1 justify-end">
                          <span className={`text-xl font-black ${i === 0 ? 'text-emerald-500' : textColor}`}>{displayVal}</span>
                          <span className="text-[9px] opacity-30 uppercase">{displayUnit}</span>
                        </div>
                        {ev && <p className={`text-[9px] font-black uppercase mt-0.5 ${ev.cls}`}>{ev.label}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-32 flex flex-col items-center justify-center space-y-2">
                <currentTypeData.icon size={28} className="opacity-20" strokeWidth={1.5} />
                <p className="text-[10px] font-black uppercase opacity-20 tracking-widest">Nessuna rilevazione</p>
                {canEdit && (
                  <button onClick={() => setShowInput(true)} className="text-[10px] font-black text-emerald-500 underline underline-offset-2">
                    Aggiungi la prima
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Adherence summary cards (ADHERENCE mode) ────────────────────────── */}
      {reportMode === 'ADHERENCE' && (() => {
        const startDate = format(addDays(new Date(), -reportPeriod), 'yyyy-MM-dd');
        const periodDoses = doses.filter(d =>
          d.patientId === targetPatientId &&
          d.date >= startDate &&
          (selectedMedId === 'all' || d.medicationId === selectedMedId)
        );
        const medsToShow = patientMeds.filter(m => selectedMedId === 'all' || m.id === selectedMedId);
        return (
          <div className="space-y-3 px-1">
            {medsToShow.length > 0 ? medsToShow.map(med => {
              const md = periodDoses.filter(d => d.medicationId === med.id);
              const taken  = md.filter(d => d.status === DoseStatus.TAKEN).length;
              const missed = md.filter(d => d.status === DoseStatus.MISSED).length;
              const total  = md.length;
              const pct    = total > 0 ? Math.round((taken / total) * 100) : null;
              const barCls = pct === null ? 'bg-slate-300' : pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500';
              const pctCls = pct === null ? 'opacity-30' : pct >= 80 ? 'text-emerald-500' : pct >= 60 ? 'text-amber-500' : 'text-red-500';
              return (
                <div key={med.id} className={`p-5 rounded-3xl border ${cardBg} ${borderColor} shadow-sm`}>
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex-1 pr-3">
                      <p className={`font-black text-sm ${textColor} leading-snug`}>{med.name}</p>
                      <p className="text-[10px] opacity-40 mt-0.5">{med.dosage} · {med.times.join(', ')}</p>
                    </div>
                    <span className={`text-3xl font-black tabular-nums ${pctCls}`}>
                      {pct !== null ? pct + '%' : '—'}
                    </span>
                  </div>
                  <div className={`h-1.5 rounded-full ${settings.isDarkMode ? 'bg-white/10' : 'bg-slate-100'}`}>
                    <div className={`h-1.5 rounded-full transition-all duration-700 ${barCls}`}
                      style={{ width: pct !== null ? `${pct}%` : '0%' }} />
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <p className="text-[9px] opacity-40">{taken} assunte · {missed} saltate · {Math.max(0, total - taken - missed)} pianificate</p>
                    <p className="text-[9px] opacity-30">ultimi {reportPeriod}g</p>
                  </div>
                </div>
              );
            }) : (
              <div className={`p-8 rounded-3xl border ${cardBg} ${borderColor} text-center`}>
                <p className="text-[10px] font-black uppercase opacity-20 tracking-widest">Nessuna terapia attiva</p>
              </div>
            )}
          </div>
        );
      })()}
      </>
      )}

      {showInput && (
        // Full-screen overlay — same pattern as AddMedication so no background
        // bleed-through, no floating modal. Keyboard slides up from below and
        // the content stays visible.
        <div
          className={`fixed inset-0 z-[200] flex flex-col animate-in slide-in-from-bottom duration-300 ${settings.isDarkMode ? 'bg-[#041a11]' : 'bg-white'}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 pt-14 pb-4 shrink-0">
            <div>
              <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest">Nuovo Dato</p>
              <h2 className={`text-3xl font-black tracking-tight ${textColor} leading-none mt-1`}>{currentTypeData.label}</h2>
            </div>
            <button
              onClick={() => setShowInput(false)}
              className="p-3 bg-emerald-500/10 text-emerald-500 rounded-2xl active:scale-90 transition-all"
            >
              <X size={22} strokeWidth={2.5} />
            </button>
          </div>

          {/* Input centred in remaining space */}
          <div className="flex-1 flex flex-col items-center justify-center px-8 gap-4">
            {activeVitalType === VitalType.PRESSURE ? (
              <div className="flex items-center justify-center gap-4 w-full">
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={systolicValue}
                  onChange={e => setSystolicValue(e.target.value.replace(/[^0-9]/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && handleAdd()}
                  placeholder="120"
                  className={`w-36 p-5 rounded-2xl border-2 text-center text-5xl font-black outline-none transition-all placeholder:opacity-20 ${settings.isDarkMode ? `border-emerald-900/40 bg-emerald-950/30 ${textColor} focus:border-emerald-500` : `border-slate-200 bg-slate-50 ${textColor} focus:border-emerald-500`}`}
                />
                <span className={`text-5xl font-black opacity-20 ${textColor}`}>/</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={diastolicValue}
                  onChange={e => setDiastolicValue(e.target.value.replace(/[^0-9]/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && handleAdd()}
                  placeholder="80"
                  className={`w-36 p-5 rounded-2xl border-2 text-center text-5xl font-black outline-none transition-all placeholder:opacity-20 ${settings.isDarkMode ? `border-emerald-900/40 bg-emerald-950/30 ${textColor} focus:border-emerald-500` : `border-slate-200 bg-slate-50 ${textColor} focus:border-emerald-500`}`}
                />
              </div>
            ) : (
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAdd()}
                placeholder="0"
                className={`w-full max-w-xs p-6 rounded-2xl border-2 text-center text-6xl font-black outline-none transition-all placeholder:opacity-20 ${settings.isDarkMode ? `border-emerald-900/40 bg-emerald-950/30 ${textColor} focus:border-emerald-500` : `border-slate-200 bg-slate-50 ${textColor} focus:border-emerald-500`}`}
              />
            )}
            {/* Unit label — inline below input, no absolute positioning */}
            <p className="text-[13px] font-black uppercase text-emerald-500 tracking-[0.4em]">
              {activeVitalType === VitalType.PRESSURE ? 'mmHg' : (getLatestValue(activeVitalType)?.unit?.split('/')[0] || '--')}
            </p>
          </div>

          {/* Save button pinned to bottom above keyboard */}
          <div className="px-6 pb-8 shrink-0" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 32px)' }}>
            <button
              // onMouseDown+preventDefault fires before the iOS blur/keyboard-dismiss
              // event so the value is captured in a single tap.
              onMouseDown={(e) => { e.preventDefault(); handleAdd(); }}
              onClick={handleAdd}
              disabled={activeVitalType === VitalType.PRESSURE ? (!systolicValue || !diastolicValue) : !/[0-9]/.test(inputValue)}
              className="w-full py-5 bg-emerald-500 text-white rounded-2xl font-black text-base shadow-lg shadow-emerald-500/20 active:scale-95 disabled:opacity-30 transition-all"
            >
              Salva Analisi
            </button>
          </div>
        </div>
      )}

      {showMedFilter && (
        <div className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className={`w-full max-w-sm rounded-[2.5rem] p-8 border ${cardBg} ${borderColor} space-y-6 shadow-2xl animate-in zoom-in duration-300 relative overflow-hidden`}>
            <div className="absolute top-0 right-0 w-40 h-40 bg-emerald-500/5 rounded-full -mr-20 -mt-20 blur-3xl" />
            
            <div className="flex justify-between items-center relative z-10">
              <h3 className={`text-xl font-black tracking-tight ${textColor}`}>Filtra Terapia</h3>
              <button onClick={() => setShowMedFilter(false)} className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl active:scale-90 transition-all">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-2 no-scrollbar relative z-10">
              <button 
                onClick={() => { setSelectedMedId('all'); setShowMedFilter(false); }}
                className={`w-full p-4 rounded-2xl border flex items-center justify-between transition-all ${selectedMedId === 'all' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500' : borderColor + ' ' + textColor + ' opacity-60'}`}
              >
                <span className="font-black text-sm">{lang === 'EN' ? 'All Therapies' : 'Tutta la Terapia'}</span>
                {selectedMedId === 'all' && <Check size={18} />}
              </button>

              {patientMeds.map(med => (
                <button 
                  key={med.id}
                  onClick={() => { setSelectedMedId(med.id); setShowMedFilter(false); }}
                  className={`w-full p-4 rounded-2xl border flex items-center justify-between transition-all ${selectedMedId === med.id ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500' : borderColor + ' ' + textColor + ' opacity-60'}`}
                >
                  <span className="font-black text-sm truncate pr-4">{med.name}</span>
                  {selectedMedId === med.id && <Check size={18} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Salute;
