
import React from 'react';
import { ShieldCheck, Plus, ChevronRight, Activity, Flame, Heart, AlertTriangle, CheckCircle2, Loader2, ArrowLeft, Users, Clock } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { DoseStatus } from '../types';
import { format } from 'date-fns';

interface CaregiverTabProps {
  onPatientSelect: (id: string) => void;
}

const CaregiverTab: React.FC<CaregiverTabProps> = ({ onPatientSelect }) => {
  const { connections, registeredUsers, medications, doses, settings, sentRequests, currentUser } = usePharmaviaStore();
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // Only show connections where this user is the caregiver (not the patient)
  const myConnections = connections.filter(c => c.caregiverId === currentUser?.id);

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-[#02140d]/60' : 'bg-white shadow-sm';
  const borderColor = settings.isDarkMode ? 'border-emerald-900/10' : 'border-slate-100';

  return (
    <div className="space-y-10 pb-24 animate-in fade-in duration-500 px-1">
      <header className="flex justify-between items-end">
        <div>
          <h1 className={`text-4xl font-black tracking-tighter ${textColor}`}>Caregiver Hub</h1>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.3em] mt-2">Network Assistiti</p>
        </div>
        <div className="p-4 bg-emerald-500/10 text-emerald-500 rounded-2xl border border-emerald-500/20">
          <ShieldCheck size={24} />
        </div>
      </header>

      {sentRequests.length > 0 && (
        <div className="space-y-4">
           <h3 className={`text-[10px] font-black uppercase tracking-[0.4em] opacity-30 px-2 ${textColor}`}>Richieste in Sospeso</h3>
           <div className="grid grid-cols-1 gap-3">
              {sentRequests.map(req => (
                <div key={req.id} className="p-5 rounded-[2rem] bg-amber-500/5 border border-amber-500/20 flex items-center justify-between">
                   <div className="flex items-center space-x-4">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                         <Clock size={18} className="animate-pulse" />
                      </div>
                      <div>
                         <p className="font-black text-amber-500 leading-none">In attesa...</p>
                         <p className="text-[8px] font-bold text-amber-500/60 uppercase mt-1">Richiesta inviata al paziente</p>
                      </div>
                   </div>
                </div>
              ))}
           </div>
        </div>
      )}

      <div className="space-y-4">
        <h3 className={`text-[10px] font-black uppercase tracking-[0.4em] opacity-30 px-2 ${textColor}`}>Pazienti Attivi</h3>
        <div className="grid grid-cols-1 gap-3">
          {myConnections.map(conn => {
            const patient = registeredUsers.find(u => u.id === conn.patientId);
            const patientDoses = doses.filter(d => d.patientId === conn.patientId && d.date === todayStr);
            const taken = patientDoses.filter(d => d.status === DoseStatus.TAKEN).length;
            const patientMeds = medications.filter(m => m.patientId === conn.patientId && !m.isArchived);
            const total = patientMeds.reduce((acc, med) => acc + med.times.length, 0);
            const adherence = total > 0 ? Math.round((taken / total) * 100) : 100;
            const hasMissed = patientDoses.some(d => d.status === DoseStatus.MISSED);

            return (
              <button 
                key={conn.patientId}
                onClick={() => onPatientSelect(conn.patientId)}
                className={`w-full p-6 rounded-[2rem] border ${cardBg} ${borderColor} flex items-center justify-between transition-all active:scale-[0.98] group`}
              >
                <div className="flex items-center space-x-5 overflow-hidden">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl shrink-0 transition-all ${hasMissed ? 'bg-red-500 text-white' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/10'}`}>
                    {conn.patientName.charAt(0)}
                  </div>
                  <div className="text-left min-w-0">
                    <h4 className={`text-lg font-black ${textColor} leading-none truncate mb-1`}>{conn.patientName}</h4>
                    <div className="flex items-center space-x-3">
                       <div className="flex items-center space-x-1">
                          <Activity size={12} className={hasMissed ? "text-red-500" : "text-emerald-500/40"} />
                          <span className={`text-[10px] font-black uppercase tracking-widest ${hasMissed ? "text-red-500" : "text-emerald-500/40"}`}>{adherence}% Aderenza</span>
                       </div>
                       {patient?.streak && patient.streak > 0 && (
                          <div className="flex items-center space-x-1 opacity-60">
                             <Flame size={12} className="text-amber-500" fill="currentColor" />
                             <span className="text-[10px] font-black text-amber-500">{patient.streak}</span>
                          </div>
                       )}
                    </div>
                  </div>
                </div>
                <ChevronRight size={20} className="text-emerald-500 opacity-20 group-hover:opacity-100 group-hover:translate-x-1 transition-all shrink-0" />
              </button>
            );
          })}
          {myConnections.length === 0 && (
            <div className="py-20 text-center border-4 border-dashed border-emerald-950/20 rounded-[3rem] opacity-20 space-y-4">
              <Users size={40} className="mx-auto" />
              <p className="text-sm font-black uppercase tracking-widest">Nessun assistito collegato</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CaregiverTab;
