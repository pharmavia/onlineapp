
import React, { useEffect } from 'react';
import { ShieldCheck, ChevronRight, Activity, Flame, Users, Clock, RefreshCw, Bell, Info, Package, AlertTriangle, ShoppingBag } from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { DoseStatus } from '../types';
import { format } from 'date-fns';

interface CaregiverTabProps {
  onPatientSelect: (id: string) => void;
}

const CaregiverTab: React.FC<CaregiverTabProps> = ({ onPatientSelect }) => {
  const { connections, registeredUsers, medications, doses, settings, sentRequests, currentUser, fetchInitialData, isInitialDataLoading, updateCaregiverMissedDelay, setToast, requestRefill, pharmacies } = usePharmaviaStore();
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // Force-refresh every time this view is shown so a connection approved while the
  // app was open (and the background fetch was throttled) is always visible.
  useEffect(() => {
    fetchInitialData(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Use String() coercion to guard against UUID type mismatches
  const myConnections = connections.filter(c => String(c.caregiverId) === String(currentUser?.id));

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-[#02140d]/60' : 'bg-white shadow-sm';
  const borderColor = settings.isDarkMode ? 'border-emerald-900/10' : 'border-slate-100';

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-500 px-1">
      <header className="flex justify-between items-end">
        <div>
          <h1 className={`text-4xl font-black tracking-tighter ${textColor}`}>Caregiver Hub</h1>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.3em] mt-2">Network Assistiti</p>
        </div>
        <button
          onClick={() => fetchInitialData(true)}
          disabled={isInitialDataLoading}
          className="p-4 bg-emerald-500/10 text-emerald-500 rounded-2xl border border-emerald-500/20 active:scale-90 transition-all disabled:opacity-40"
          title="Aggiorna"
        >
          <RefreshCw size={22} className={isInitialDataLoading ? 'animate-spin' : ''} />
        </button>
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
            // Use the actual generated dose count for today (same denominator as Oggi screen)
            // so the percentage matches what the patient sees.
            const total = patientDoses.length;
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
                       {(patient?.streak ?? 0) > 0 && (
                          <div className="flex items-center space-x-1 opacity-60">
                             <Flame size={12} className="text-amber-500" fill="currentColor" />
                             <span className="text-[10px] font-black text-amber-500">{patient!.streak}</span>
                          </div>
                       )}
                    </div>
                    {/* Caregiver missed-dose alert delay per patient */}
                    <div className="mt-2 space-y-1" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <Bell size={9} className={settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'} />
                        <span className={`text-[8px] font-bold uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                          Avviso dose mancata dopo:
                        </span>
                        {/* Info tooltip */}
                        <span
                          title="Dopo quanti minuti dall'orario della dose vuoi essere avvisato se il paziente non l'ha ancora confermata? (Default: 10 min)"
                          className={`cursor-help ${settings.isDarkMode ? 'text-slate-600' : 'text-slate-300'}`}
                        >
                          <Info size={9} />
                        </span>
                      </div>
                      <div className="flex gap-1">
                        {[2, 5, 10, 15, 30].map(m => (
                          <button
                            key={m}
                            onClick={async e => {
                              e.stopPropagation();
                              await updateCaregiverMissedDelay(conn.patientId, m);
                              setToast(`Avviso dose mancata: ${m} min dopo l'orario ✅`, 'success');
                            }}
                            className={`px-2 py-0.5 rounded text-[8px] font-black transition-all active:scale-90 ${
                              (conn.missedDoseDelayMinutes ?? 10) === m
                                ? 'bg-emerald-500 text-white shadow-sm'
                                : settings.isDarkMode ? 'bg-emerald-950/40 text-emerald-500/40 border border-emerald-900/20' : 'bg-slate-100 text-slate-400 border border-slate-200'
                            }`}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Medication overview — visible without clicking through */}
                    {(() => {
                      const patientMeds = medications.filter(m => m.patientId === conn.patientId && !m.isArchived);
                      if (patientMeds.length === 0) return null;
                      const lowStock = patientMeds.filter(
                        m => m.totalDoses > 0 && m.remainingDoses <= m.lowStockThreshold
                      );
                      return (
                        <div className="mt-2 space-y-1.5" onClick={e => e.stopPropagation()}>
                          {/* Summary row */}
                          <div className="flex items-center gap-1.5">
                            <Package size={9} className={settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'} />
                            <span className={`text-[8px] font-bold ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                              {patientMeds.length} farm.
                            </span>
                            {lowStock.length > 0 && (
                              <span className="flex items-center gap-0.5 text-[8px] font-black text-amber-500">
                                <AlertTriangle size={8} />
                                {lowStock.length} scorta bassa
                              </span>
                            )}
                          </div>
                          {/* Low-stock medicine chips with optional refill button */}
                          {lowStock.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {lowStock.map(med => {
                                const outOfStock = med.remainingDoses === 0;
                                const pharmacy = pharmacies.find(p => p.id === med.preferredPharmacyId);
                                const canRefill = conn.permissions.manageRefills && pharmacy;
                                return (
                                  <div
                                    key={med.id}
                                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[8px] font-black ${
                                      outOfStock
                                        ? 'bg-red-500/10 text-red-500'
                                        : 'bg-amber-500/10 text-amber-500'
                                    }`}
                                  >
                                    <span>{outOfStock ? '❌' : '📦'} {med.name}: {med.remainingDoses}</span>
                                    {canRefill && (
                                      <button
                                        onClick={async e => {
                                          e.stopPropagation();
                                          const res = await requestRefill(conn.patientId, pharmacy!.id, med.id);
                                          if (res.success) setToast(`Refill richiesto: ${med.name} ✅`, 'success');
                                          else setToast(res.error || 'Errore refill', 'error');
                                        }}
                                        className="ml-0.5 underline text-emerald-500 active:scale-90 transition-all"
                                      >
                                        ordina
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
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
