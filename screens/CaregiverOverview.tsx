
import React from 'react';
import { Users, Flame, Heart, ChevronRight, Activity, Bell, AlertTriangle, ShieldCheck, CheckCircle2, ShoppingBag } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { format } from 'date-fns';
import { it } from 'date-fns/locale/it';
import { DoseStatus } from '../types';

interface CaregiverOverviewProps {
  onPatientSelect: (id: string) => void;
}

const CaregiverOverview: React.FC<CaregiverOverviewProps> = ({ onPatientSelect }) => {
  const { currentUser, connections, registeredUsers, medications, doses, vitals, settings } = usePharmaviaStore();

  const patientConnections = connections.filter(c => c.caregiverId === currentUser?.id);
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-[#02140d]/40 border-[#082b1d]' : 'bg-white border-slate-200 shadow-sm';

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <header className="flex justify-between items-end">
        <div>
          <h1 className={`text-4xl font-black tracking-tighter ${textColor}`}>Caregiver Hub</h1>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mt-2">Monitoraggio Network</p>
        </div>
        <div className="w-12 h-12 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center border border-emerald-500/20">
          <Activity size={24} />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6">
        {patientConnections.map(conn => {
          const patient = registeredUsers.find(u => u.id === conn.patientId);
          const patientMeds = medications.filter(m => m.patientId === conn.patientId && !m.isArchived);
          const patientDoses = doses.filter(d => d.patientId === conn.patientId && d.date === todayStr);
          const taken = patientDoses.filter(d => d.status === DoseStatus.TAKEN).length;
          const total = medications.filter(m => m.patientId === conn.patientId && !m.isArchived).reduce((acc, med) => acc + med.times.length, 0);
          
          const adherence = total > 0 ? Math.round((taken / total) * 100) : 100;
          const latestVital = vitals.filter(v => v.patientId === conn.patientId).sort((a,b) => b.timestamp - a.timestamp)[0];
          
          const hasMissed = patientDoses.some(d => d.status === DoseStatus.MISSED);

          return (
            <button 
              key={conn.patientId}
              onClick={() => onPatientSelect(conn.patientId)}
              className={`p-8 rounded-[3rem] border-2 text-left transition-all active:scale-95 hover:border-emerald-500 ${cardBg} relative overflow-hidden`}
            >
              {hasMissed && (
                <div className="absolute top-0 right-0 left-0 h-1 bg-red-500 animate-pulse" />
              )}
              
              <div className="flex justify-between items-start mb-6">
                <div className="flex items-center space-x-4">
                  <div className="w-16 h-16 rounded-[1.5rem] bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-black text-2xl border border-emerald-500/20">
                    {conn.patientName.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className={`text-2xl font-black ${textColor}`}>{conn.patientName}</h3>
                      {patient?.pharmacyId && (
                        <div className="px-2 py-0.5 bg-brand-primary/10 text-brand-primary text-[8px] font-black uppercase rounded-full border border-brand-primary/20 flex items-center space-x-1">
                          <ShoppingBag size={8} />
                          <span>Hub Active</span>
                        </div>
                      )}
                    </div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-500 opacity-60">{conn.relationship}</p>
                  </div>
                </div>
                
                {patient?.streak && patient.streak > 0 && (
                   <div className="flex items-center space-x-2 bg-amber-500/10 text-amber-500 px-4 py-2 rounded-2xl border border-amber-500/20">
                      <Flame size={18} fill="currentColor" />
                      <span className="text-lg font-black">{patient.streak}</span>
                   </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="p-5 bg-emerald-500/5 rounded-3xl border border-emerald-500/10">
                    <p className="text-[9px] font-black uppercase text-emerald-500/40 tracking-widest mb-2">Aderenza Oggi</p>
                    <div className="flex items-baseline space-x-1">
                      <span className={`text-2xl font-black ${textColor}`}>{adherence}%</span>
                      <span className="text-[9px] font-bold opacity-30">({taken}/{total})</span>
                    </div>
                 </div>
                 
                 <div className={`p-5 rounded-3xl border ${latestVital ? 'bg-blue-500/5 border-blue-500/10' : 'bg-slate-500/5 border-slate-500/10'}`}>
                    <p className="text-[9px] font-black uppercase opacity-40 tracking-widest mb-2">Ultima Analisi</p>
                    {latestVital ? (
                      <div className="flex items-center space-x-2">
                        <Heart size={16} className="text-blue-500" />
                        <span className={`text-xl font-black ${textColor}`}>{latestVital.value}</span>
                        <span className="text-[9px] font-bold opacity-30">{latestVital.unit}</span>
                      </div>
                    ) : (
                      <span className="text-xs font-bold opacity-20">Nessun dato</span>
                    )}
                 </div>
              </div>

              <div className="mt-6 flex items-center justify-between pt-6 border-t border-emerald-950/20">
                 <div className="flex -space-x-2">
                    {conn.permissions.confirm && <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white border-2 border-[#041a11]" title="Può confermare"><CheckCircle2 size={14} /></div>}
                    {conn.permissions.view && <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white border-2 border-[#041a11]" title="Può vedere"><Activity size={14} /></div>}
                    {conn.permissions.edit && <div className="w-8 h-8 rounded-full bg-amber-500 flex items-center justify-center text-white border-2 border-[#041a11]" title="Può modificare"><ShieldCheck size={14} /></div>}
                 </div>
                 <div className="flex items-center space-x-2 text-emerald-500 font-black text-[10px] uppercase">
                    <span>Vedi Dettaglio</span>
                    <ChevronRight size={16} />
                 </div>
              </div>
            </button>
          );
        })}

        {patientConnections.length === 0 && (
           <div className="py-24 text-center border-4 border-dashed border-emerald-950/20 rounded-[3rem] space-y-4">
              <Users size={48} className="mx-auto text-emerald-500 opacity-20" />
              <div className="space-y-1">
                <p className={`text-xl font-black ${textColor} opacity-40`}>Nessun Assistito</p>
                <p className="text-xs font-bold text-emerald-500/30 uppercase tracking-widest">Vai in bacheca per collegarti</p>
              </div>
           </div>
        )}
      </div>
    </div>
  );
};

export default CaregiverOverview;