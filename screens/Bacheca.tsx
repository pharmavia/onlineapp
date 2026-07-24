
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Users, ShoppingBag, Heart, ExternalLink, Clock, MapPin, FileText, Download,
  Star, Zap, Map as MapIcon, List, Navigation, LocateFixed, Search, Loader2, Check,
  Plus, Minus, Maximize2, Minimize2, Navigation2, X, Phone
} from 'lucide-react';
import { usePharmaviaStore } from '../store';
import { UserRole } from '../types';
import { format } from 'date-fns';

// ── Security helpers ──────────────────────────────────────────────────────────
function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
function safeUrl(url: string): string | null {
  try {
    const u = new URL(url.startsWith('http') ? url : 'https://' + url);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    return null;
  } catch { return null; }
}

// ── Opening-hours popup formatter ─────────────────────────────────────────────
// The DB stores opening_hours as a JSON string like:
// {"lun":{"open":true,"from":"08:30","to":"12:30","from2":"15:30","to2":"19:30"},...}
// This converts it to readable lines for the Leaflet popup.
function formatHoursForPopup(raw?: string | null): string {
  if (!raw) return '';
  try {
    const h = JSON.parse(raw) as Record<string, { open: boolean; from: string; to: string; from2?: string; to2?: string }>;
    const labels: Record<string, string> = { lun:'Lun', mar:'Mar', mer:'Mer', gio:'Gio', ven:'Ven', sab:'Sab', dom:'Dom' };
    return Object.entries(h).map(([k, v]) => {
      const name = labels[k] ?? k;
      if (!v?.open) return `<span style="opacity:.45">${name}: Chiuso</span>`;
      const s1 = `${v.from}–${v.to}`;
      const s2 = v.from2 ? ` &nbsp;/&nbsp; ${v.from2}–${v.to2}` : '';
      return `<span><b>${name}</b>: ${s1}${s2}</span>`;
    }).join('<br>');
  } catch { return ''; }
}

const Bacheca: React.FC = () => {
  const { 
    currentUser, settings, offers, pharmacies, connections, registeredUsers, patientLicenses
  } = usePharmaviaStore();
  
  const isCaregiver = currentUser?.role === UserRole.CAREGIVER;
  
  const [searchTerm, setSearchTerm] = useState('');
  const [userCoords, setUserCoords] = useState<{lat: number, lng: number} | null>(null);
  const [showMapModal, setShowMapModal] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [openPharmacyId, setOpenPharmacyId] = useState<string | null>(null);
  const [mapSearchTerm, setMapSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(12);

  const [isListView, setIsListView] = useState(true);
  const toggleView = () => setIsListView(v => !v);

  // Pharmacy IDs the current user (or their patients if caregiver) has private access to
  const accessiblePrivatePharmacyIds = useMemo(() => {
    const ids = new Set<string>();
    if (currentUser?.pharmacyId) ids.add(currentUser.pharmacyId);
    if (isCaregiver) {
      const connectedPatientIds = connections
        .filter(c => c.caregiverId === currentUser?.id)
        .map(c => c.patientId);
      registeredUsers
        .filter(u => connectedPatientIds.includes(u.id) && u.pharmacyId)
        .forEach(u => ids.add(u.pharmacyId!));
    }
    return ids;
  }, [currentUser, isCaregiver, connections, registeredUsers]);
  
  const mapRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const handleFindOnMap = (pharmacyId: string) => {
    const ph = pharmacies.find(p => p.id === pharmacyId);
    setShowMapModal(true);
    setMapSearchTerm('');
    setShowSuggestions(false);
    
    setTimeout(() => {
      if (ph && mapRef.current) {
        mapRef.current.invalidateSize();
        
        // Calculate a target center that places the marker lower on the screen
        // to avoid being covered by the search bar
        const zoom = 15;
        const point = mapRef.current.project([ph.lat, ph.lng], zoom);
        point.y -= 140; // Shift the center up, so the marker appears lower
        const targetLatLng = mapRef.current.unproject(point, zoom);
        
        mapRef.current.flyTo(targetLatLng, zoom);
        
        // Find and open the popup for this pharmacy
        markersLayerRef.current.eachLayer((layer: any) => {
          if (layer instanceof (window as any).L.Marker) {
            const pos = layer.getLatLng();
            if (pos.lat === ph.lat && pos.lng === ph.lng) {
              layer.openPopup();
            }
          }
        });
      }
    }, 600);
  };

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        err => console.debug("GPS location limited")
      );
    }
  }, []);

  // Map Initialization (Only once or when dark mode changes)
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !showMapModal) return;

    const timer = setTimeout(() => {
      const mapContainer = document.getElementById('bacheca-map-modal');
      if (!mapContainer || (mapContainer as any)._leaflet_id) return;

      const initialCenter = userCoords ? [userCoords.lat, userCoords.lng] : [44.4132, 12.1971];
      mapRef.current = L.map('bacheca-map-modal', { 
        center: initialCenter, 
        zoom: 12, 
        zoomControl: false,
        fadeAnimation: true,
        markerZoomAnimation: true
      });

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
      L.tileLayer(tileUrl, {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(mapRef.current);
      
      markersLayerRef.current = L.layerGroup().addTo(mapRef.current);
      setIsMapReady(true);
    }, 100);

    return () => { 
      if (mapRef.current) { 
        mapRef.current.remove(); 
        mapRef.current = null; 
        setIsMapReady(false);
      } 
    };
  }, [settings.isDarkMode, showMapModal]);

  // Handle Map Resizing
  useEffect(() => {
    if (mapRef.current && showMapModal) {
      setTimeout(() => mapRef.current.invalidateSize(), 300);
    }
  }, [showMapModal]);

  // Update Markers (Fast, no map destruction)
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !mapRef.current || !markersLayerRef.current) return;

    markersLayerRef.current.clearLayers();

    // Show all active hubs with appropriate colors
    pharmacies.forEach(p => {
      if (p.isArchived || p.status === 'suspended') return;
      
      // Filter by map search term if present
      if (mapSearchTerm && !p.name.toLowerCase().includes(mapSearchTerm.toLowerCase()) && !p.address.toLowerCase().includes(mapSearchTerm.toLowerCase())) {
        return;
      }
      
      const isMyHub = p.id === currentUser?.pharmacyId || (isCaregiver && accessiblePrivatePharmacyIds.has(p.id));
      const hubBadgeLabel = p.id === currentUser?.pharmacyId ? 'Il tuo Hub' : 'Hub Paziente';
      const markerColor = isMyHub ? 'bg-brand-primary' : 'bg-brand-secondary';
      
      // Adaptive size based on zoom
      const baseSize = Math.max(16, Math.min(48, currentZoom * 2));
      const iconSize: [number, number] = [baseSize, baseSize];
      const iconAnchor: [number, number] = [baseSize / 2, baseSize / 2];
      const svgSize = Math.round(baseSize * 0.45);

      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div style="width: ${baseSize}px; height: ${baseSize}px;" class="rounded-lg ${markerColor} border-2 border-white flex items-center justify-center text-white shadow-lg transition-all hover:scale-110"><svg width="${svgSize}" height="${svgSize}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg></div>`,
        iconSize: iconSize, 
        iconAnchor: iconAnchor
      });

      const popupContent = `
        <div style="font-family:sans-serif;min-width:260px;max-width:310px;padding:18px;line-height:1.6">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:12px">
            <strong style="font-size:17px;color:#0f172a;line-height:1.2;font-weight:800">${escapeHtml(p.name)}</strong>
            ${isMyHub ? `<span style="background:#059669;color:#fff;font-size:10px;font-weight:800;text-transform:uppercase;padding:3px 10px;border-radius:999px;white-space:nowrap;flex-shrink:0">${hubBadgeLabel}</span>` : ''}
          </div>
          <p style="font-size:13px;color:#334155;font-weight:600;text-transform:uppercase;letter-spacing:.04em;margin-bottom:12px;display:flex;align-items:flex-start;gap:6px">
            <svg style="flex-shrink:0;margin-top:2px" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
            ${escapeHtml(p.address)}
          </p>
          ${formatHoursForPopup(p.openingHours) ? `
          <div style="font-size:12px;color:#059669;border-top:1px solid #e2e8f0;padding-top:12px;margin-bottom:12px;display:flex;align-items:flex-start;gap:8px">
            <svg style="flex-shrink:0;margin-top:2px" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <div style="line-height:1.7">${formatHoursForPopup(p.openingHours)}</div>
          </div>` : ''}
          ${p.phone ? `
          <a href="tel:${encodeURIComponent(p.phone)}" style="font-size:13px;color:#059669;font-weight:700;text-decoration:none;display:flex;align-items:center;gap:7px;margin-bottom:8px">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            ${escapeHtml(p.phone)}
          </a>` : ''}
          ${p.website && safeUrl(p.website) ? `
          <a href="${escapeHtml(safeUrl(p.website)!)}" target="_blank" rel="noopener noreferrer" style="font-size:13px;color:#059669;font-weight:700;text-decoration:none;display:flex;align-items:center;gap:7px;margin-bottom:12px">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            ${escapeHtml(p.website.replace(/^https?:\/\//, ''))}
          </a>` : ''}
          <a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.address)}" target="_blank"
            style="display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:12px;background:#10b981;color:#fff;border-radius:12px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;text-decoration:none;margin-top:6px">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M9 18l6-6-6-6"/></svg>
            Ottieni Indicazioni
          </a>
        </div>
      `;

      const marker = L.marker([p.lat, p.lng], { icon }).addTo(markersLayerRef.current).bindPopup(popupContent, {
        maxWidth: 300,
        className: 'modern-popup',
        autoPanPaddingTopLeft: [50, 160],
        autoPanPaddingBottomRight: [50, 50],
        closeButton: false,
        closeOnMove: false
      });

      if (openPharmacyId === p.id) {
        setTimeout(() => marker.openPopup(), 10);
      }
    });

    if (userCoords) {
      L.circleMarker([userCoords.lat, userCoords.lng], { radius: 6, color: '#fff', fillColor: '#3b82f6', fillOpacity: 1, weight: 2 }).addTo(markersLayerRef.current);
    }
  }, [pharmacies, userCoords, currentUser, mapSearchTerm, currentZoom, showMapModal, isMapReady]);

  const mapSuggestions = useMemo(() => {
    if (!mapSearchTerm.trim()) return [];
    return pharmacies
      .filter(p => !p.isArchived && p.status !== 'suspended')
      .filter(p => 
        p.name.toLowerCase().includes(mapSearchTerm.toLowerCase()) || 
        p.address.toLowerCase().includes(mapSearchTerm.toLowerCase())
      )
      .slice(0, 5);
  }, [pharmacies, mapSearchTerm]);

  const sortedOffers = useMemo(() => {
    return [...offers]
      .filter(o => {
        const ph = pharmacies.find(p => p.id === o.pharmacyId);
        if (!ph || ph.isArchived || ph.status === 'suspended') return false;

        if (o.isPrivate) {
          // Show private offers only to users with access:
          // - patients whose hub posted it
          // - caregivers whose connected patients belong to that hub
          return accessiblePrivatePharmacyIds.has(o.pharmacyId);
        }

        const matchesSearch = !searchTerm ||
          o.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
          o.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
          ph.name.toLowerCase().includes(searchTerm.toLowerCase());
        
        return matchesSearch;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [offers, pharmacies, searchTerm, currentUser]);

  const textColor = settings.isDarkMode ? 'text-white' : 'text-slate-900';
  const cardBg = settings.isDarkMode ? 'bg-slate-900/40 backdrop-blur-xl border-emerald-500/10' : 'bg-white shadow-xl border-slate-100';

  return (
    <div className="space-y-8 pb-24 animate-in fade-in duration-500 px-1 pt-4">
      <header className="space-y-6 px-1">
        <div className="flex justify-between items-start">
          <div>
            <h1 className={`text-4xl font-black tracking-tight ${textColor}`}>Hub News</h1>
            <p className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.3em] mt-2 opacity-60">Network & Social</p>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={toggleView}
              className={`p-4 rounded-2xl shadow-xl active:scale-90 transition-all border ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-emerald-500' : 'bg-white border-slate-100 text-emerald-500'}`}
              title={isListView ? "Vista Schede" : "Vista Lista"}
            >
              {isListView ? <Maximize2 size={24} strokeWidth={2.5} /> : <List size={24} strokeWidth={2.5} />}
            </button>
            <button 
              onClick={() => setShowMapModal(true)}
              className={`p-4 rounded-2xl shadow-xl active:scale-90 transition-all border ${settings.isDarkMode ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' : 'bg-white border-slate-100 text-emerald-500'}`}
            >
              <MapIcon size={24} strokeWidth={2.5} />
            </button>
          </div>
        </div>
        
        <div className="relative group">
          <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none">
            <Search className="text-emerald-500/30 group-focus-within:text-emerald-500 transition-colors" size={20} />
          </div>
          <input 
            placeholder="Cerca offerte o news..." 
            value={searchTerm} 
            onChange={e => setSearchTerm(e.target.value)} 
            className={`w-full p-6 pl-14 rounded-3xl border-2 ${settings.isDarkMode ? 'bg-slate-900/40 border-emerald-500/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'} outline-none focus:border-emerald-500 font-bold transition-all shadow-inner placeholder:opacity-20`} 
          />
        </div>
      </header>

      <div className="space-y-6 px-1">
         <h3 className="text-[10px] font-black uppercase tracking-[0.4em] opacity-30 px-3">Ultime dalla Community</h3>
          {sortedOffers.length > 0 ? sortedOffers.map((offer, index) => {
            const isFirst = index === 0;
            const pharmacy = pharmacies.find(p => p.id === offer.pharmacyId);
            const isHub = offer.pharmacyId === currentUser?.pharmacyId;

            if (isListView) {
              return (
                <div 
                  key={offer.id} 
                  id={isFirst ? "offer-card-0" : undefined}
                  className={`p-4 rounded-3xl border ${cardBg} flex items-center gap-4 group hover:scale-[1.01] transition-all`}
                >
                  <div className={`w-12 h-12 rounded-2xl ${isHub ? 'bg-emerald-500' : 'bg-slate-800'} flex items-center justify-center text-white shrink-0 shadow-lg`}>
                    <ShoppingBag size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className={`font-black text-sm truncate ${textColor}`}>{offer.title}</h4>
                      {offer.isPrivate && (
                        <div className="flex items-center gap-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 text-[7px] font-black uppercase px-1.5 py-0.5 rounded shadow-sm">
                          <Star size={8} className="text-emerald-500" fill="currentColor" />
                          <span>Solo Hub</span>
                        </div>
                      )}
                    </div>
                    <p className="text-[10px] font-bold opacity-40 uppercase tracking-tight truncate">
                      {pharmacy?.name} • {format(offer.timestamp, 'd MMM')}
                    </p>
                    {offer.description && (
                      <p className={`text-[10px] font-medium opacity-60 mt-1 line-clamp-1 ${textColor}`}>
                        {offer.description}
                      </p>
                    )}
                  </div>
                  {offer.imageUrl && (
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-emerald-500/10 shrink-0">
                      <img src={offer.imageUrl} className="w-full h-full object-cover" alt="" referrerPolicy="no-referrer" />
                    </div>
                  )}
                  <div className="flex gap-1">
                    {offer.externalLink && safeUrl(offer.externalLink) && (
                      <a href={safeUrl(offer.externalLink)!} target="_blank" rel="noopener noreferrer" className="p-3 text-emerald-500 hover:bg-emerald-500/10 rounded-xl transition-colors">
                        <ExternalLink size={20} />
                      </a>
                    )}
                    <button 
                      onClick={() => handleFindOnMap(offer.pharmacyId)}
                      className="p-3 text-emerald-500 hover:bg-emerald-500/10 rounded-xl transition-colors"
                    >
                      <Navigation2 size={20} />
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div 
                key={offer.id} 
                id={isFirst ? "offer-card-0" : undefined}
                className={`p-8 rounded-[2.5rem] border ${cardBg} space-y-6 overflow-hidden relative shadow-2xl animate-in slide-in-from-bottom duration-700 hover:scale-[1.01] transition-all group`}
              >
                <div className="flex items-center space-x-4 relative z-20">
                   <div className={`w-11 h-11 rounded-xl ${isHub ? 'bg-emerald-500' : 'bg-slate-800'} flex items-center justify-center text-white shadow-lg group-hover:rotate-6 transition-transform`}>
                     <ShoppingBag size={20} />
                   </div>
                   <div className="flex-1 min-w-0">
                     <div className="flex items-center gap-2 flex-wrap">
                       <h4 className={`font-black uppercase text-[11px] tracking-[0.2em] truncate ${isHub ? 'text-emerald-500' : 'text-slate-500'}`}>{pharmacy?.name}</h4>
                       {offer.isPrivate && (
                         <div className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 text-[7px] font-black uppercase rounded-md flex items-center space-x-1 shrink-0">
                           <Star size={8} className="text-emerald-500" fill="currentColor" strokeWidth={3} />
                           <span>Solo Hub</span>
                         </div>
                       )}
                     </div>
                     <p className="text-[9px] font-bold opacity-40 uppercase tracking-widest mt-1">{format(offer.timestamp, 'd MMM yyyy')}</p>
                   </div>
                </div>

                {offer.imageUrl && (
                  <div className={`w-full rounded-3xl overflow-hidden border-2 border-emerald-500/10 shadow-inner relative z-20 ${
                    offer.imageFit === 'contain' ? '' : 'h-56'
                  }`}>
                     <img
                       src={offer.imageUrl}
                       className={`w-full block ${
                         offer.imageFit === 'contain'
                           ? 'h-auto object-contain'
                           : 'h-full object-cover group-hover:scale-110 transition-transform duration-700'
                       }`}
                       style={offer.imageFit !== 'contain' ? { objectPosition: `center ${offer.imageCropY ?? 50}%` } : undefined}
                       alt={offer.title}
                       referrerPolicy="no-referrer"
                     />
                     {offer.imageFit !== 'contain' && <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />}
                  </div>
                )}

                <div className="space-y-4 relative z-20">
                  <h3 className={`text-2xl font-black leading-tight tracking-tight ${textColor}`}>{offer.title}</h3>
                  <p className={`text-sm font-medium leading-relaxed opacity-60 ${textColor}`}>
                    {offer.description}
                  </p>
                </div>

                <div className="pt-6 flex items-center justify-between border-t border-emerald-500/10 relative z-20">
                   <div className="flex items-center space-x-2 text-[10px] font-black uppercase opacity-30">
                      <Clock size={14} />
                      <span>{format(offer.timestamp, 'd MMM')}</span>
                   </div>
                   <div className="flex items-center space-x-4">
                     {offer.externalLink && safeUrl(offer.externalLink) && (
                       <a href={safeUrl(offer.externalLink)!} target="_blank" rel="noopener noreferrer" className="flex items-center space-x-2 font-black text-[10px] uppercase text-emerald-500 group/link">
                         <span>Vedi Offerta</span>
                         <ExternalLink size={16} className="group-hover/link:translate-x-1 group-hover/link:-translate-y-1 transition-transform" />
                       </a>
                     )}
                     <button 
                       onClick={() => handleFindOnMap(offer.pharmacyId)}
                       className="flex items-center space-x-2 font-black text-[10px] uppercase text-emerald-500 group/map"
                     >
                       <span>Mappa</span>
                       <Navigation2 size={16} className="group-hover/map:scale-110 transition-transform" />
                     </button>
                   </div>
                </div>
                
                <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
              </div>
            );
          }) : (
             <div className="py-24 text-center space-y-4 animate-in fade-in duration-1000">
                <div className="w-20 h-20 bg-emerald-500/5 rounded-full flex items-center justify-center mx-auto text-emerald-500/20">
                  <FileText size={40} strokeWidth={1} />
                </div>
                <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-20">Nessun post disponibile</p>
             </div>
          )}
      </div>

      {/* Map Modal Overlay */}
      {showMapModal && (
        <div className="fixed inset-0 z-[2000] bg-slate-950/90 backdrop-blur-xl animate-in fade-in duration-300 flex flex-col">
          {/* Header — respects device safe-area so it never overlaps the status bar */}
          <div
            className="px-6 pb-4 flex justify-between items-center relative z-10 shrink-0"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 16px) + 16px)' }}
          >
            <div>
              <h2 className="text-white text-2xl font-black tracking-tight">Mappa Hub</h2>
              <p className="text-[10px] font-black uppercase text-emerald-500 tracking-widest mt-1">Network Pharmavia</p>
            </div>
            <button 
              onClick={() => setShowMapModal(false)}
              className="p-4 bg-white/10 text-white rounded-2xl active:scale-90 transition-all hover:bg-rose-500"
            >
              <X size={24} strokeWidth={3} />
            </button>
          </div>

          {/* Search bar — OUTSIDE overflow-hidden so dropdown + touch events work correctly */}
          <div className="px-6 pb-3 relative z-[1001] shrink-0">
            <div className="relative">
              <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                <Search className="text-emerald-500" size={16} />
              </div>
              <input 
                placeholder="Cerca Hub sulla mappa..." 
                value={mapSearchTerm}
                onFocus={() => setShowSuggestions(true)}
                onChange={e => {
                  setMapSearchTerm(e.target.value);
                  setShowSuggestions(true);
                }}
                className="w-full py-4 pl-12 pr-10 bg-white/95 backdrop-blur-xl border border-slate-200 rounded-2xl text-[12px] font-bold text-slate-900 outline-none focus:border-emerald-500 shadow-2xl transition-all"
              />
              {mapSearchTerm && (
                <button 
                  onClick={() => { setMapSearchTerm(''); setShowSuggestions(false); }}
                  className="absolute inset-y-0 right-4 flex items-center text-slate-400 hover:text-rose-500 transition-colors"
                >
                  <X size={16} />
                </button>
              )}
              {showSuggestions && mapSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white/98 backdrop-blur-2xl border border-slate-100 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  {mapSuggestions.map(p => (
                    <button
                      key={p.id}
                      onClick={() => handleFindOnMap(p.id)}
                      className="w-full p-4 text-left hover:bg-emerald-500/5 transition-colors flex items-center gap-3 border-b border-slate-50 last:border-none"
                    >
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                        <MapPin size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-black text-slate-900 truncate">{p.name}</p>
                        <p className="text-[10px] font-bold text-slate-400 truncate uppercase tracking-tight mt-0.5">{p.address}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Map container — overflow-hidden only applies to map tiles, NOT the search bar */}
          <div className="flex-1 relative mx-4 mb-6 rounded-[2rem] overflow-hidden border-2 border-white/10 shadow-2xl min-h-0">
            <div id="bacheca-map-modal" className="h-full w-full z-0" />
            
            {/* Map Controls */}
            <div className="absolute bottom-6 right-6 z-[1001] flex flex-col space-y-3">
              <button onClick={() => mapRef.current?.zoomIn()} className="p-4 bg-white text-slate-900 rounded-2xl shadow-2xl active:scale-90 transition-all"><Plus size={20} strokeWidth={2.5}/></button>
              <button onClick={() => mapRef.current?.zoomOut()} className="p-4 bg-white text-slate-900 rounded-2xl shadow-2xl active:scale-90 transition-all"><Minus size={20} strokeWidth={2.5}/></button>
              <button 
                onClick={() => {
                  if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(pos => {
                      const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                      setUserCoords(coords);
                      mapRef.current?.flyTo([coords.lat, coords.lng], 14);
                    });
                  }
                }} 
                className="p-4 bg-emerald-500 text-white rounded-2xl shadow-2xl active:scale-90 transition-all"
              >
                <LocateFixed size={20} strokeWidth={2.5}/>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Bacheca;
