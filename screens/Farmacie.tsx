
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Search, ShoppingBag, BadgeCheck, LocateFixed, Map as MapIcon, 
  Navigation, MapPin, Loader2, ArrowRight, Clock, UserMinus, X,
  Maximize2, List
} from 'lucide-react';
import { usePharmaviaStore } from '../store';

// ── Opening Hours display helpers ─────────────────────────────────────────────
type DayKey = 'lun'|'mar'|'mer'|'gio'|'ven'|'sab'|'dom';
interface DayHours { open: boolean; from: string; to: string; from2?: string; to2?: string; }
const TODAY_KEY = (['dom','lun','mar','mer','gio','ven','sab'] as DayKey[])[new Date().getDay()];
const getTodayHours = (raw?: string | null): DayHours | null => {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (p && typeof p === 'object' && 'lun' in p)
      return (p as Record<DayKey, DayHours>)[TODAY_KEY] ?? null;
  } catch {}
  return null;
};
// ─────────────────────────────────────────────────────────────────────────────

const Farmacie: React.FC = () => {
  const { settings, pharmacies, currentUser, connectToPharmacy, unlinkPharmacy, hubRequests, setToast, immediateDisconnect } = usePharmaviaStore();
  const [searchTerm, setSearchTerm] = useState('');
  const [userCoords, setUserCoords] = useState<{lat: number, lng: number} | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [isUnlinking, setIsUnlinking] = useState(false);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(14);
  const [isMapReady, setIsMapReady] = useState(false);
  const [openPharmacyId, setOpenPharmacyId] = useState<string | null>(null);

  const [isListView, setIsListView] = useState(true);
  const toggleListView = () => setIsListView(v => !v);
  
  const mapRef = useRef<any | null>(null);
  const markersLayerRef = useRef<any | null>(null);

  const pendingDisconnection = useMemo(() => {
    return hubRequests.find(r => r.patientId === currentUser?.id && r.status === 'disconnection_requested');
  }, [hubRequests, currentUser]);

  const pendingConnection = useMemo(() => {
    return (id: string) => hubRequests.find(r => r.patientId === currentUser?.id && r.pharmacyId === id && r.status === 'pending');
  }, [hubRequests, currentUser]);

  const handleUnlink = async () => {
    setIsUnlinking(true);
    const res = await immediateDisconnect();
    setIsUnlinking(false);
    setConfirmingDisconnect(false);
    if (!res?.success) {
      setToast('Errore durante la disconnessione: ' + (res?.error || 'Errore sconosciuto'), 'error');
    }
  };

  const linkedPharmacy = useMemo(() => {
    return pharmacies.find(p => p.id === currentUser?.pharmacyId);
  }, [pharmacies, currentUser]);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        err => console.debug("GPS location limited")
      );
    }
  }, []);

  const calcDist = (lat: number, lng: number) => {
    if (!userCoords) return null;
    const R = 6371; 
    const dLat = (lat - userCoords.lat) * Math.PI / 180;
    const dLon = (lng - userCoords.lng) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(userCoords.lat * Math.PI / 180) * Math.cos(lat * Math.PI / 180) * 
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const sortedPharmacies = useMemo(() => {
    return pharmacies
      .filter(p => !p.isArchived && p.status !== 'suspended')
      .filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => {
        const aIsHub = a.id === currentUser?.pharmacyId;
        const bIsHub = b.id === currentUser?.pharmacyId;
        if (aIsHub && !bIsHub) return -1;
        if (!aIsHub && bIsHub) return 1;
        const distA = calcDist(a.lat, a.lng) || 9999;
        const distB = calcDist(b.lat, b.lng) || 9999;
        return distA - distB;
      });
  }, [pharmacies, userCoords, searchTerm, currentUser]);

  // Map Initialization
  useEffect(() => {
    const L = (window as any).L;
    if (!L || viewMode !== 'map') return;

    const timer = setTimeout(() => {
      const mapContainer = document.getElementById('map-farmacie');
      if (!mapContainer || (mapContainer as any)._leaflet_id) return;

      const initialCenter = userCoords ? [userCoords.lat, userCoords.lng] : [44.4132, 12.1971];
      mapRef.current = L.map('map-farmacie', { center: initialCenter, zoom: 14, zoomControl: false });

      mapRef.current.on('zoomend', () => {
        setCurrentZoom(mapRef.current.getZoom());
      });

      mapRef.current.on('popupopen', (e: any) => {
        const ph = pharmacies.find(p => p.lat === e.popup._source._latlng.lat && p.lng === e.popup._source._latlng.lng);
        if (ph) setOpenPharmacyId(ph.id);
      });

      mapRef.current.on('popupclose', () => {
        setOpenPharmacyId(null);
      });
      
      const tileUrl = settings.isDarkMode 
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
      L.tileLayer(tileUrl).addTo(mapRef.current);
      markersLayerRef.current = L.layerGroup().addTo(mapRef.current);
      setIsMapReady(true);
    }, 400);

    return () => { 
      clearTimeout(timer);
      // Always clean up the map instance — the closure captures viewMode at
      // effect-creation time so checking viewMode here is unreliable.
      if (mapRef.current) {
        try { mapRef.current.remove(); } catch (_) {}
        mapRef.current = null;
        markersLayerRef.current = null;
        setIsMapReady(false);
      }
    };
  }, [viewMode, settings.isDarkMode]);

  // Marker Updates
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !mapRef.current || !markersLayerRef.current) return;

    markersLayerRef.current.clearLayers();

    pharmacies.forEach(p => {
      if (p.isArchived || p.status === 'suspended') return;
      const isHub = p.id === currentUser?.pharmacyId;
      const markerColor = isHub ? 'bg-emerald-500' : 'bg-slate-500';
      
      const baseSize = Math.max(16, Math.min(48, currentZoom * 2.5));
      const iconSize: [number, number] = [baseSize, baseSize];
      const iconAnchor: [number, number] = [baseSize / 2, baseSize / 2];
      const svgSize = Math.round(baseSize * 0.5);

      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div style="width: ${baseSize}px; height: ${baseSize}px;" class="rounded-xl ${markerColor} border-2 border-white flex items-center justify-center text-white shadow-lg"><svg width="${svgSize}" height="${svgSize}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg></div>`,
        iconSize: iconSize, iconAnchor: iconAnchor
      });
      const marker = L.marker([p.lat, p.lng], { icon }).addTo(markersLayerRef.current).bindPopup(`<div class="p-2 font-black text-xs">${p.name}</div>`, {
        closeOnClick: false,
        closeOnMove: false
      });

      if (openPharmacyId === p.id) {
        setTimeout(() => marker.openPopup(), 10);
      }
    });

    if (userCoords) {
      L.circleMarker([userCoords.lat, userCoords.lng], { radius: 8, color: '#fff', fillColor: '#3b82f6', fillOpacity: 1, weight: 3 }).addTo(markersLayerRef.current);
    }
  }, [pharmacies, userCoords, currentUser, currentZoom, viewMode, isMapReady]);

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-slate-900/40 backdrop-blur-xl border-emerald-500/10' : 'bg-white shadow-xl border-slate-100';

  const handleConnect = async (id: string) => {
    setConnectingId(id);
    await connectToPharmacy(id);
    setConnectingId(null);
  };

  return (
    <div className="space-y-8 pb-24 animate-in fade-in duration-500 px-1 pt-4">
      <header className="flex justify-between items-end px-2">
        <div>
          <h1 className={`text-4xl font-black tracking-tight ${textColor}`}>Farmacie</h1>
          <p className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.3em] mt-2 opacity-60">Network Pharmavia</p>
        </div>
        <div className="flex items-center gap-2">
          {viewMode === 'list' && (
            <button 
              onClick={toggleListView}
              className={`p-3 rounded-2xl border transition-all ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-emerald-500' : 'bg-white border-slate-100 text-emerald-500'}`}
              title={isListView ? "Vista Schede" : "Vista Lista"}
            >
              {isListView ? <Maximize2 size={20} strokeWidth={2.5} /> : <List size={20} strokeWidth={2.5} />}
            </button>
          )}
          <div className="flex bg-emerald-500/10 p-1 rounded-2xl border border-emerald-500/10">
             <button onClick={() => setViewMode('list')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${viewMode === 'list' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-emerald-500/50 hover:text-emerald-500'}`}>Lista</button>
             <button onClick={() => setViewMode('map')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${viewMode === 'map' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-emerald-500/50 hover:text-emerald-500'}`}>Mappa</button>
          </div>
        </div>
      </header>

      <div className="relative group px-1">
        <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none">
          <Search className="text-emerald-500/30 group-focus-within:text-emerald-500 transition-colors" size={20} />
        </div>
        <input 
          placeholder="Cerca hub Pharmavia..." 
          value={searchTerm} 
          onChange={e => setSearchTerm(e.target.value)} 
          className={`w-full p-6 pl-14 rounded-3xl border-2 ${settings.isDarkMode ? 'bg-slate-900/40 border-emerald-500/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'} outline-none focus:border-emerald-500 font-bold transition-all shadow-inner placeholder:opacity-20`} 
        />
      </div>

      {viewMode === 'list' ? (
        <div className="space-y-4 px-1">
          {sortedPharmacies.map(p => {
            const isHub = p.id === currentUser?.pharmacyId;
            const dist = calcDist(p.lat, p.lng);

            if (isListView) {
              return (
                <div key={p.id} className={`p-4 rounded-3xl border transition-all duration-300 ${isHub ? 'bg-emerald-500/[0.03] border-emerald-500/30' : cardBg} flex items-center gap-4 group hover:scale-[1.01]`}>
                  <div className={`w-10 h-10 rounded-xl ${isHub ? 'bg-emerald-500' : 'bg-slate-800'} flex items-center justify-center text-white shrink-0 shadow-lg`}>
                    <ShoppingBag size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className={`font-black text-sm truncate ${textColor}`}>{p.name}</h4>
                      {isHub && <BadgeCheck size={12} className="text-emerald-500" />}
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] font-bold opacity-40 uppercase truncate">
                        {dist ? `${dist.toFixed(1)} km • ` : ''}{p.address}
                      </p>
                      {pendingConnection(p.id) && (
                        <span className="text-[7px] font-black uppercase bg-emerald-500/10 text-emerald-500 px-1 rounded">In attesa</span>
                      )}
                      {pendingDisconnection && isHub && (
                        <span className="text-[7px] font-black uppercase bg-amber-500/10 text-amber-500 px-1 rounded">Scollegamento</span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {isHub ? (
                      <button 
                        onClick={() => setConfirmingDisconnect(true)} 
                        disabled={isUnlinking}
                        className="p-3 text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors"
                      >
                        {isUnlinking ? <Loader2 size={20} className="animate-spin" /> : <UserMinus size={20} />}
                      </button>
                    ) : (
                      <button 
                        onClick={() => handleConnect(p.id)}
                        disabled={connectingId === p.id}
                        className="p-3 text-emerald-500 hover:bg-emerald-500/10 rounded-xl transition-colors"
                      >
                        {connectingId === p.id ? <Loader2 size={20} className="animate-spin" /> : <Navigation size={20} fill="currentColor" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div key={p.id} className={`p-6 rounded-[2.5rem] border transition-all duration-300 ${isHub ? 'bg-emerald-500/[0.03] border-emerald-500/30 shadow-emerald-500/5 shadow-xl' : cardBg} group hover:scale-[1.01]`}>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center space-x-4 flex-1 min-w-0">
                    <div className={`w-14 h-14 rounded-2xl ${isHub ? 'bg-emerald-500' : 'bg-slate-800'} flex items-center justify-center text-white shrink-0 shadow-lg relative`}>
                      <ShoppingBag size={24} />
                      {isHub && <div className="absolute -top-1 -right-1 w-4 h-4 bg-white rounded-full flex items-center justify-center text-emerald-500 shadow-sm"><BadgeCheck size={12} strokeWidth={3} /></div>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <h4 className={`font-black text-lg truncate ${textColor}`}>{p.name}</h4>
                      </div>
                      <div className="flex items-center space-x-2 mt-1 opacity-40">
                        <MapPin size={10} className="text-emerald-500" />
                        <p className="text-[10px] font-bold uppercase truncate">{dist ? `${dist.toFixed(1)} km • ` : ''}{p.address}</p>
                      </div>
                      {p.openingHours && (() => {
                        const todayH = getTodayHours(p.openingHours);
                        if (!todayH) return (
                          <div className="flex items-center space-x-2 mt-1 opacity-60">
                            <Clock size={10} className="text-emerald-500" />
                            <p className="text-[10px] font-black uppercase text-emerald-500 truncate">{p.openingHours}</p>
                          </div>
                        );
                        return (
                          <div className={`inline-flex items-center space-x-1.5 mt-1.5 px-2 py-0.5 rounded-lg ${todayH.open ? 'bg-emerald-500/10' : 'bg-rose-500/10'}`}>
                            <Clock size={9} className={todayH.open ? 'text-emerald-500' : 'text-rose-500'} />
                            <p className={`text-[10px] font-black uppercase ${todayH.open ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {todayH.open
                                ? `Oggi: ${todayH.from}–${todayH.to}${todayH.from2 ? ` | ${todayH.from2}–${todayH.to2}` : ''}`
                                : 'Oggi: Chiuso'}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {isHub ? (
                      <div className="flex flex-col items-end space-y-2">
                        {pendingDisconnection ? (
                          <div className="flex items-center space-x-2 px-4 py-2 bg-amber-500/10 text-amber-500 text-[10px] font-black uppercase rounded-xl border border-amber-500/20">
                            <Clock size={12} className="animate-pulse" />
                            <span>Richiesta inviata</span>
                          </div>
                        ) : (
                          <button 
                            onClick={() => setConfirmingDisconnect(true)} 
                            disabled={isUnlinking}
                            className="px-5 py-2.5 bg-rose-500/10 text-rose-500 text-[10px] font-black uppercase rounded-xl border border-rose-500/20 active:scale-95 transition-all flex items-center space-x-2 hover:bg-rose-500 hover:text-white"
                          >
                            {isUnlinking ? <Loader2 size={12} className="animate-spin" /> : <UserMinus size={12} />}
                            <span>Disconnetti</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-end space-y-2">
                        {pendingConnection(p.id) ? (
                          <div className="flex items-center space-x-2 px-4 py-2 bg-emerald-500/10 text-emerald-500 text-[10px] font-black uppercase rounded-xl border border-emerald-500/20">
                            <Clock size={12} className="animate-pulse" />
                            <span>In attesa</span>
                          </div>
                        ) : (
                          <button 
                            onClick={() => handleConnect(p.id)}
                            disabled={connectingId === p.id}
                            className="px-5 py-2.5 bg-emerald-500 text-white text-[10px] font-black uppercase rounded-xl shadow-lg shadow-emerald-500/20 active:scale-95 transition-all flex items-center space-x-2 hover:bg-emerald-600"
                          >
                            {connectingId === p.id ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} fill="white" />}
                            <span>Connetti Hub</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`relative h-[550px] rounded-[3rem] overflow-hidden border-4 mx-1 ${settings.isDarkMode ? 'border-emerald-900/20 shadow-2xl shadow-emerald-500/5' : 'border-white shadow-2xl'}`}>
           <div id="map-farmacie" className="h-full w-full" />
           <button
             onClick={() => {
               if (!navigator.geolocation) { setToast('GPS non disponibile su questo dispositivo', 'error'); return; }
               navigator.geolocation.getCurrentPosition(
                 pos => {
                   const { latitude: lat, longitude: lng } = pos.coords;
                   setUserCoords({ lat, lng });
                   mapRef.current?.flyTo([lat, lng], 15);
                 },
                 () => setToast('Posizione non disponibile — controlla i permessi GPS', 'error')
               );
             }}
             className="absolute bottom-8 right-8 z-[1000] p-5 bg-emerald-500 text-white rounded-2xl shadow-2xl active:scale-90 transition-all hover:bg-emerald-600"
           >
             <LocateFixed size={24} strokeWidth={2.5} />
           </button>
        </div>
      )}

      {confirmingDisconnect && (
        <div className="fixed inset-0 z-[400] bg-brand-dark/60 flex items-center justify-center p-6 backdrop-blur-md">
           <div className={`w-full max-w-sm rounded-[3rem] border-2 p-10 space-y-8 animate-in zoom-in duration-300 relative overflow-hidden shadow-[0_0_50px_rgba(16,185,129,0.1)] ${settings.isDarkMode ? 'bg-[#041a11] border-emerald-500/30' : 'bg-white border-emerald-200'}`}>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-60" />
              
              <div className="text-center space-y-6">
                 <div className="w-24 h-24 bg-emerald-500/10 text-emerald-500 rounded-[2.5rem] flex items-center justify-center mx-auto border border-emerald-500/20 shadow-inner">
                    <ShoppingBag size={48} strokeWidth={2} className="drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                 </div>
                 <div className="space-y-3">
                    <h3 className={`text-3xl font-black tracking-tighter ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Hub Collegato</h3>
                    <p className={`text-[11px] font-black uppercase tracking-[0.2em] leading-relaxed px-4 ${settings.isDarkMode ? 'text-white/40' : 'text-slate-500'}`}>
                       Sei collegato a <span className="text-emerald-500 font-black">{linkedPharmacy?.name}</span>. 
                       Vuoi disconnetterti? L&apos;operazione è immediata.
                    </p>
                 </div>
              </div>

              <div className="space-y-4">
                 <button 
                   onClick={handleUnlink}
                   disabled={isUnlinking}
                   className="w-full py-6 bg-red-500 text-white rounded-[2rem] font-black text-xs uppercase tracking-[0.2em] shadow-2xl flex items-center justify-center space-x-3 active:scale-95 hover:bg-red-600 transition-all group"
                 >
                    {isUnlinking ? <Loader2 className="animate-spin" size={20} /> : <UserMinus size={20} strokeWidth={3} className="group-hover:scale-110 transition-transform duration-300" />}
                    <span>Scollega Hub</span>
                 </button>
                 <button 
                   onClick={() => setConfirmingDisconnect(false)}
                   className={`w-full py-5 rounded-[2rem] font-black text-[10px] uppercase tracking-[0.3em] transition-all border ${settings.isDarkMode ? 'bg-white/5 text-white/30 border-white/5 hover:text-white hover:bg-white/10' : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200'}`}
                 >
                    Mantieni Collegamento
                 </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default Farmacie;
