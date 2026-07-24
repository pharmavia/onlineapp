
import React, { useState, useMemo, useRef } from 'react';
import { 
  Heart, Droplets, Scale, Thermometer, X, TrendingUp, Users, 
  ChevronRight, Plus, Activity, CalendarCheck, Filter, ChevronDown, Check, ArrowLeft, ShieldAlert
} from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { VitalType, UserRole, DoseStatus } from '../types';
import { LineChart, Line, XAxis, Tooltip, ResponsiveContainer, CartesianGrid, YAxis } from 'recharts';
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
    if (!targetPatientId) return;
    if (isCaregiver && !connection?.permissions.edit) {
      setToast("Non hai il permesso di aggiungere dati", "error");
      return;
    }
    const isPressure = activeVitalType === VitalType.PRESSURE;
    if (isPressure ? (!systolicValue || !diastolicValue) : !inputValue) return;

    const unitMap: Record<VitalType, string> = {
      // Encode diastolic in the unit string so we can display 120/80 without a schema change
      [VitalType.PRESSURE]: `MMHG/${diastolicValue}`,
      [VitalType.GLUCOSE]: 'MG/DL',
      [VitalType.WEIGHT]: 'KG',
      [VitalType.TEMP]: '°C'
    };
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
      }, reportPeriod, Array.from(selectedVitalTypes));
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

  const adherenceData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(new Date(), -i);
      return format(d, 'yyyy-MM-dd');
    }).reverse();

    return last7Days.map(dateStr => {
      const dayDoses = doses.filter(d => 
        d.patientId === targetPatientId && 
        d.date === dateStr && 
        (selectedMedId === 'all' || d.medicationId === selectedMedId)
      );
      const taken = dayDoses.filter(d => d.status === DoseStatus.TAKEN).length;
      const total = dayDoses.length;
      return {
        time: format(new Date(dateStr), 'dd/MM'),
        value: total > 0 ? Math.round((taken / total) * 100) : 100
      };
    });
  }, [doses, targetPatientId, selectedMedId]);

  const chartData = useMemo(() => {
    if (reportMode === 'ADHERENCE') return adherenceData;
    return vitals
      .filter(v => v.type === activeVitalType && v.patientId === targetPatientId)
      .sort((a, b) => a.timestamp - b.timestamp)
      .map(v => ({ time: format(v.timestamp, 'dd/MM'), value: v.value }));
  }, [reportMode, adherenceData, vitals, activeVitalType, targetPatientId]);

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
              { id: VitalType.PRESSURE, label: '🫀 Press.' },
              { id: VitalType.GLUCOSE,  label: '🩸 Glicemia' },
              { id: VitalType.WEIGHT,   label: '⚖️ Peso' },
              { id: VitalType.TEMP,     label: '🌡️ Temp.' },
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

      <div className={`mx-1 p-8 rounded-3xl border ${cardBg} ${borderColor} space-y-8 shadow-xl relative overflow-hidden`}>
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full -mr-16 -mt-16 blur-3xl" />
        <div className="flex justify-between items-center relative z-10">
          <h3 className={`font-black text-[10px] uppercase tracking-[0.4em] ${textColor} opacity-30`}>
            {reportMode === 'VITALS' ? `Andamento ${currentTypeData.label}` : `Aderenza ${selectedMedName}`}
          </h3>
          <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-500">
            <TrendingUp size={16} />
          </div>
        </div>
        <div className="h-48 w-full relative z-10">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid vertical={false} stroke={settings.isDarkMode ? '#10b98110' : '#f1f5f9'} strokeDasharray="3 3" />
                <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: settings.isDarkMode ? '#10b98140' : '#94a3b8', fontWeight: 'bold' }} />
                <YAxis hide domain={reportMode === 'ADHERENCE' ? [0, 100] : ['auto', 'auto']} />
                <Tooltip 
                  contentStyle={{ backgroundColor: settings.isDarkMode ? '#0f172a' : '#fff', borderRadius: '1.25rem', border: `1px solid ${settings.isDarkMode ? '#10b98130' : '#e2e8f0'}`, fontSize: '10px', color: settings.isDarkMode ? '#fff' : '#0f172a', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', padding: '12px' }} 
                  itemStyle={{ fontWeight: '900', color: '#10b981' }}
                  labelStyle={{ opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '4px', fontWeight: '900' }}
                  cursor={{ stroke: '#10b981', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                <Line 
                  type="monotone" 
                  dataKey="value" 
                  stroke="#10b981" 
                  strokeWidth={5} 
                  dot={{ r: 5, fill: '#10b981', stroke: settings.isDarkMode ? '#0f172a' : '#fff', strokeWidth: 2.5 }} 
                  activeDot={{ r: 8, fill: '#10b981', stroke: '#fff', strokeWidth: 3 }} 
                  animationDuration={1500}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex flex-col items-center justify-center opacity-20 space-y-3">
              <Activity size={40} strokeWidth={1} />
              <p className="text-[10px] font-black uppercase tracking-[0.2em]">Dati non disponibili</p>
            </div>
          )}
        </div>
        {reportMode === 'ADHERENCE' && (
           <div className={`p-5 rounded-2xl border ${settings.isDarkMode ? 'bg-emerald-500/5 border-emerald-500/10' : 'bg-emerald-50 border-emerald-100'} relative z-10`}>
              <div className="flex items-center space-x-2 mb-2">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                <p className="text-[9px] font-black uppercase text-emerald-500 tracking-[0.2em] opacity-60">Insight Aderenza</p>
              </div>
              <p className={`text-[11px] font-medium leading-relaxed italic opacity-70 ${textColor}`}>
                Questo grafico mostra la percentuale di dosi confermate negli ultimi 10 giorni. {selectedMedId === 'all' ? 'Tutte le terapie incluse.' : `Focus specifico su ${selectedMedName}.`}
              </p>
           </div>
        )}
      </div>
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
