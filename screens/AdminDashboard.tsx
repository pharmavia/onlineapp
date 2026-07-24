
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { usePharmaviaStore } from '../store';
import { 
  Plus, ShoppingBag, LogOut, Edit2, X, Save, 
  Loader2, Archive, Users, Search, Map as MapIcon, Database, Zap, 
  ShieldCheck as ShieldIcon, UserCheck, Ban, Terminal,
  LayoutDashboard, Check, Navigation,
  RefreshCw, LayoutGrid, List, Power, RotateCcw, ShieldAlert,
  BarChart3, PieChart as PieIcon, TrendingUp, Filter, Activity,
  Mail, Clock, AlertCircle, Building2, CreditCard, ChevronDown,
  Settings, Truck, FileText, Link2, Globe, Download
} from 'lucide-react';
import { PharmacyProfile, UserRole, DoseStatus } from '../types';
import { supabase } from '../supabaseClient';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  PieChart, Pie, Cell, AreaChart, Area 
} from 'recharts';

// ── Opening Hours ─────────────────────────────────────────────────────────────
const WEEK_DAYS = [
  { key: 'lun' as const, label: 'Lun' }, { key: 'mar' as const, label: 'Mar' },
  { key: 'mer' as const, label: 'Mer' }, { key: 'gio' as const, label: 'Gio' },
  { key: 'ven' as const, label: 'Ven' }, { key: 'sab' as const, label: 'Sab' },
  { key: 'dom' as const, label: 'Dom' },
];
type DayKey = 'lun'|'mar'|'mer'|'gio'|'ven'|'sab'|'dom';
interface DayHours { open: boolean; from: string; to: string; from2?: string; to2?: string; }
type HoursData = Record<DayKey, DayHours>;
const DEFAULT_HOURS: HoursData = {
  lun: { open: true, from: '08:30', to: '12:30', from2: '15:30', to2: '19:30' },
  mar: { open: true, from: '08:30', to: '12:30', from2: '15:30', to2: '19:30' },
  mer: { open: true, from: '08:30', to: '12:30', from2: '15:30', to2: '19:30' },
  gio: { open: true, from: '08:30', to: '12:30', from2: '15:30', to2: '19:30' },
  ven: { open: true, from: '08:30', to: '12:30', from2: '15:30', to2: '19:30' },
  sab: { open: true, from: '08:30', to: '13:00' },
  dom: { open: false, from: '09:00', to: '12:00' },
};
const parseHoursData = (raw?: string | null): HoursData => {
  if (!raw) return { ...DEFAULT_HOURS };
  try {
    const p = JSON.parse(raw);
    if (p && typeof p === 'object' && 'lun' in p) return p as HoursData;
  } catch {}
  return { ...DEFAULT_HOURS };
};
// ─────────────────────────────────────────────────────────────────────────────

const AdminDashboard: React.FC = () => {
  const { 
    pharmacies, logout, createPharmacy, updatePharmacy, 
    registeredUsers, fetchInitialData, suspendUser, suspendPharmacy, restorePharmacy,
    refillRequests, doses, patientLicenses, hubRequests
  } = usePharmaviaStore();
  
  const [activeTab, setActiveTab] = useState<'active' | 'archive' | 'users' | 'map' | 'diagnostics' | 'hub-config'>('active');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showModal, setShowModal] = useState(false);
  const [editingPh, setEditingPh] = useState<PharmacyProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'patients' | 'caregivers' | 'admins' | 'invited'>('all');
  // User direct-edit (admin only)
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserForm, setEditUserForm] = useState({ name: '', phone: '', taxCode: '', role: '' });
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [userEditError, setUserEditError] = useState('');
  // Hub integration forms
  const [hubIntForms, setHubIntForms] = useState<Record<string, { webhookUrl: string; supportsDelivery: boolean; deliveryRadius: number }>>({});
  const [savingHubId, setSavingHubId] = useState<string | null>(null);
  const [webhookTestId, setWebhookTestId] = useState<string | null>(null);
  const [webhookResults, setWebhookResults] = useState<Record<string, 'ok' | 'err'>>({});
  // Analytics Selector
  const [selectedPhId, setSelectedPhId] = useState<string>('global');
  
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any>([]);
  const flyToTarget = useRef<[number, number] | null>(null);
  
  const [form, setForm] = useState({
    name: '', addr: '', email: '', lic: 50, lat: 44.4132, lng: 12.1971, phone: '', website: '', openingHours: JSON.stringify(DEFAULT_HOURS), isArchived: false, status: 'active' as 'active' | 'suspended'
  });

  const [rawCoords, setRawCoords] = useState('');
  const [coordsInvalid, setCoordsInvalid] = useState(false);

  useEffect(() => {
    fetchInitialData();
    const channel = supabase
      .channel('master-sync-v7')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pharmacies' }, () => fetchInitialData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => fetchInitialData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'offers' }, () => fetchInitialData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // Leaflet Map Initialization
  useEffect(() => {
    const L = (window as any).L;
    if (!L || activeTab !== 'map') return;
    
    let resizeObserver: ResizeObserver | null = null;
    const timer = setTimeout(() => {
      const mapContainer = document.getElementById('master-map');
      if (!mapContainer || (mapContainer as any)._leaflet_id) return;

      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      const initialCenter: [number, number] = flyToTarget.current || [44.4132, 12.1971];
      mapRef.current = L.map('master-map', { center: initialCenter, zoom: flyToTarget.current ? 14 : 6, zoomControl: false });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png').addTo(mapRef.current);
      
      mapRef.current.whenReady(() => { setTimeout(() => mapRef.current.invalidateSize(), 100); });
      resizeObserver = new ResizeObserver(() => { if (mapRef.current) mapRef.current.invalidateSize(); });
      resizeObserver.observe(mapContainer);
      refreshMarkers();
    }, 400);

    return () => {
      clearTimeout(timer);
      if (resizeObserver) resizeObserver.disconnect();
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  }, [activeTab]);

  const refreshMarkers = () => {
    const L = (window as any).L;
    if (!L || !mapRef.current) return;
    markersRef.current.forEach((m: any) => m.remove());
    markersRef.current = [];
    pharmacies.filter(p => !p.isArchived).forEach(p => {
      const isSuspended = p.status === 'suspended';
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div class="w-8 h-8 rounded-lg ${isSuspended ? 'bg-brand-warning' : 'bg-brand-primary'} border-2 border-white flex items-center justify-center text-white shadow-lg transition-colors"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg></div>`,
        iconSize: [32, 32], iconAnchor: [16, 16]
      });
      const marker = L.marker([Number(p.lat), Number(p.lng)], { icon }).addTo(mapRef.current).bindPopup(`<div class="p-2 font-display font-extrabold text-xs text-brand-dark">${p.name}</div>`);
      markersRef.current.push(marker);
    });
  };

  useEffect(() => { if (activeTab === 'map' && mapRef.current) refreshMarkers(); }, [pharmacies]);

  const activeHubs = useMemo(() => pharmacies.filter(p => !p.isArchived), [pharmacies]);
  const archivedHubs = useMemo(() => pharmacies.filter(p => p.isArchived), [pharmacies]);
  
  const stats = useMemo(() => {
    const isGlobal = selectedPhId === 'global';
    const targetPh = pharmacies.find(p => p.id === selectedPhId);
    const targetUsers = isGlobal ? registeredUsers : registeredUsers.filter(u => u.pharmacyId === selectedPhId);
    const targetRefills = isGlobal ? refillRequests : refillRequests.filter(r => r.pharmacyId === selectedPhId);
    const targetDoses = isGlobal ? doses : doses.filter(d => targetUsers.some(u => u.id === d.patientId));
    // Use patientLicenses (from licenses table) as the source of truth — usedLicenses column can be stale
    const targetLicenses = isGlobal ? patientLicenses : patientLicenses.filter(l => l.pharmacyId === selectedPhId);
    const targetHubRequests = isGlobal ? hubRequests : hubRequests.filter(r => r.pharmacyId === selectedPhId);

    const taken = targetDoses.filter(d => d.status === DoseStatus.TAKEN).length;
    const completedDoses = targetDoses.filter(d => d.status === DoseStatus.TAKEN || d.status === DoseStatus.MISSED).length;
    const totalD = targetDoses.length;
    // Adherence = taken / all generated doses (matches in-app formula)
    const adherence = totalD > 0 ? Math.round((taken / totalD) * 100) : null;

    return {
      totalUsers: targetUsers.length,
      activeHubs: isGlobal ? activeHubs.length : (targetPh?.status === 'active' ? 1 : 0),
      // Real count from the licenses table, not the stale usedLicenses column
      activeLicenses: targetLicenses.length,
      totalCapacity: isGlobal ? pharmacies.reduce((acc, curr) => acc + (curr.totalLicenses || 0), 0) : (targetPh?.totalLicenses || 0),
      refillsTotal: targetRefills.length,
      adherence: adherence,
      invitedCount: targetUsers.filter(u => u.registrationStatus === 'invited').length,
      provisionedCount: targetUsers.filter(u => u.registrationStatus === 'provisioned').length,
      suspendedCount: targetUsers.filter(u => u.status === 'suspended').length,
      pendingHubRequests: targetHubRequests.filter(r => r.status === 'pending').length,
    };
  }, [registeredUsers, activeHubs, pharmacies, refillRequests, selectedPhId, doses, patientLicenses, hubRequests]);

  const roleChartData = useMemo(() => {
    const users = selectedPhId === 'global' ? registeredUsers : registeredUsers.filter(u => u.pharmacyId === selectedPhId);
    const activePatients = users.filter(u => (u.role === UserRole.BASE_PATIENT || u.role === UserRole.HUB_PATIENT) && u.status !== 'suspended' && u.registrationStatus === 'active');
    const invitedPatients = users.filter(u => (u.role === UserRole.BASE_PATIENT || u.role === UserRole.HUB_PATIENT) && u.registrationStatus === 'invited');
    const provisionedPatients = users.filter(u => (u.role === UserRole.BASE_PATIENT || u.role === UserRole.HUB_PATIENT) && u.registrationStatus === 'provisioned');
    return [
      { name: 'Pazienti Attivi', value: activePatients.length },
      { name: 'Caregivers', value: users.filter(u => u.role === UserRole.CAREGIVER).length },
      { name: 'Invitati', value: invitedPatients.length },
      { name: 'Config. Avvio', value: provisionedPatients.length },
      { name: 'Staff Hub', value: users.filter(u => u.role === UserRole.PHARMACY_ADMIN).length },
      { name: 'Sospesi', value: users.filter(u => u.status === 'suspended').length },
    ].filter(d => d.value > 0);
  }, [registeredUsers, selectedPhId]);

  // Per-hub breakdown for the diagnostics table
  const perHubBreakdown = useMemo(() => {
    return activeHubs.map(hub => {
      const hubLicenses = patientLicenses.filter(l => l.pharmacyId === hub.id);
      const hubUsers = registeredUsers.filter(u => u.pharmacyId === hub.id);
      const hubRefills = refillRequests.filter(r => r.pharmacyId === hub.id);
      const hubDoses = doses.filter(d => hubUsers.some(u => u.id === d.patientId));
      const taken = hubDoses.filter(d => d.status === DoseStatus.TAKEN).length;
      const adherence = hubDoses.length > 0 ? Math.round((taken / hubDoses.length) * 100) : null;
      const invited = hubUsers.filter(u => u.registrationStatus === 'invited').length;
      return {
        id: hub.id,
        name: hub.name,
        usedLicenses: hubLicenses.length,
        totalLicenses: hub.totalLicenses,
        activePatients: hubUsers.filter(u => u.registrationStatus === 'active').length,
        invited,
        refills: hubRefills.length,
        adherence,
        status: hub.status,
      };
    });
  }, [activeHubs, patientLicenses, registeredUsers, refillRequests, doses]);

  const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#F97316', '#8B5CF6', '#EF4444'];

  // Populate hub integration forms when entering hub-config tab
  useEffect(() => {
    if (activeTab !== 'hub-config') return;
    const init: Record<string, { webhookUrl: string; supportsDelivery: boolean; deliveryRadius: number }> = {};
    activeHubs.forEach(h => {
      if (!hubIntForms[h.id]) {
        init[h.id] = { webhookUrl: h.webhookUrl || '', supportsDelivery: h.supportsDelivery || false, deliveryRadius: h.deliveryRadius || 5 };
      }
    });
    if (Object.keys(init).length) setHubIntForms(f => ({ ...f, ...init }));
  }, [activeTab, activeHubs]);

  const handleSaveHubIntegration = async (hubId: string) => {
    // Defense-in-depth: component is only rendered for SUPER_ADMIN but guard anyway
    if (!pharmacies.some(p => p.id === hubId)) return;
    setSavingHubId(hubId);
    const f = hubIntForms[hubId];
    await updatePharmacy(hubId, { webhookUrl: f.webhookUrl || undefined, supportsDelivery: f.supportsDelivery, deliveryRadius: f.deliveryRadius });
    setSavingHubId(null);
  };

  const handleTestWebhook = async (hubId: string) => {
    const url = hubIntForms[hubId]?.webhookUrl;
    if (!url) return;
    setWebhookTestId(hubId);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'ping', source: 'pharmavia', timestamp: Date.now() }) });
      setWebhookResults(r => ({ ...r, [hubId]: res.ok ? 'ok' : 'err' }));
    } catch { setWebhookResults(r => ({ ...r, [hubId]: 'err' })); }
    setWebhookTestId(null);
  };

  const handleSaveUser = async () => {
    if (!editingUserId) return;
    // Defense-in-depth: only SUPER_ADMIN may write to another user's profile.
    // The RLS policy (is_super_admin()) enforces this at the DB level too.
    const me = usePharmaviaStore.getState().currentUser;
    if (me?.role !== UserRole.SUPER_ADMIN) return;
    setIsSavingUser(true); setUserEditError('');
    const { error } = await supabase.from('profiles').update({
      name: editUserForm.name.trim() || null,
      phone: editUserForm.phone.trim() || null,
      tax_code: editUserForm.taxCode.trim().toUpperCase() || null,
      role: editUserForm.role,
    }).eq('id', editingUserId);
    setIsSavingUser(false);
    if (error) { setUserEditError(error.message); return; }
    await fetchInitialData(true);
    setEditingUserId(null);
  };

  const exportNetworkPDF = async () => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const { format: fmt } = await import('date-fns');
    const { it: locale } = await import('date-fns/locale/it');
    const PW = 210, PH = 297, ML = 14, CW = 182, HDRH = 22, BOT = 16;
    const EME: [number,number,number] = [16,185,129];
    const DARK: [number,number,number] = [30,41,59];
    const MUTE: [number,number,number] = [148,163,184];
    const LINE: [number,number,number] = [226,232,240];
    const WHT: [number,number,number] = [255,255,255];
    const ALTB: [number,number,number] = [248,250,252];
    const now = new Date();
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const drawHdr = (p: number, t: number) => {
      doc.setFillColor(...EME); doc.rect(0,0,PW,HDRH-2,'F');
      doc.setFillColor(12,160,110); doc.rect(0,HDRH-2,PW,2,'F');
      doc.setFontSize(9); doc.setFont('helvetica','bold'); doc.setTextColor(...WHT);
      doc.text('NETWORK ANALYTICS REPORT', ML, 11);
      doc.setFontSize(6.5); doc.setFont('helvetica','normal'); doc.setTextColor(200,240,220);
      doc.text('Sistema di Gestione PharmaVia — Uso Riservato', ML, 17);
      doc.setFontSize(9); doc.setFont('helvetica','bold'); doc.setTextColor(...WHT);
      doc.text('PharmaVia', PW-ML, 11, { align:'right' });
      doc.setFontSize(6.5); doc.setFont('helvetica','normal'); doc.setTextColor(200,240,220);
      doc.text('Pag. '+p+' / '+t, PW-ML, 17, { align:'right' });
    };
    const drawFtr = () => {
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(ML,PH-9,PW-ML,PH-9);
      doc.setFontSize(6); doc.setFont('helvetica','normal'); doc.setTextColor(...MUTE);
      doc.text('PharmaVia — Report Riservato. Documento generato automaticamente dal sistema.', PW/2, PH-6, { align:'center' });
    };
    drawHdr(1,1);
    // Summary block
    const sy = HDRH+4;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.35);
    doc.rect(ML,sy,CW,28,'S');
    doc.setFillColor(...EME); doc.rect(ML,sy,2.5,28,'F');
    doc.setFontSize(7); doc.setFont('helvetica','bold'); doc.setTextColor(...EME);
    doc.text('RIEPILOGO NETWORK', ML+5, sy+5);
    doc.setFontSize(6); doc.setFont('helvetica','italic'); doc.setTextColor(...MUTE);
    doc.text('Generato: '+fmt(now, 'dd MMMM yyyy HH:mm', { locale }), PW-ML, sy+5, { align:'right' });
    const summaryItems = [
      { label:'Hub Attivi', value: String(activeHubs.length) },
      { label:'Pazienti Totali', value: String(registeredUsers.filter(u=>u.role==='HUB_PATIENT'||u.role==='BASE_PATIENT').length) },
      { label:'Licenze Usate', value: String(patientLicenses.length)+' / '+String(activeHubs.reduce((a,h)=>a+(h.totalLicenses||0),0)) },
      { label:'Refill Totali', value: String(refillRequests.length) },
    ];
    const sw4 = CW/4;
    summaryItems.forEach((s,i) => {
      const sx = ML+5+i*sw4;
      doc.setFontSize(14); doc.setFont('helvetica','bold'); doc.setTextColor(...DARK);
      doc.text(s.value, sx, sy+17);
      doc.setFontSize(6); doc.setFont('helvetica','normal'); doc.setTextColor(...MUTE);
      doc.text(s.label.toUpperCase(), sx, sy+23);
    });
    let y = sy+34;
    // Per-hub table
    autoTable(doc, {
      startY: y,
      head: [['Hub / Farmacia', 'Indirizzo', 'Licenze', 'Pazienti Attivi', 'Refill', 'Aderenza', 'Stato']],
      body: perHubBreakdown.map(h => [
        h.name,
        activeHubs.find(p=>p.id===h.id)?.address||'—',
        h.usedLicenses+' / '+h.totalLicenses,
        h.activePatients,
        h.refills,
        h.adherence !== null ? h.adherence+'%' : 'N/D',
        h.status==='suspended'?'Sospeso':'Attivo',
      ]),
      theme:'striped',
      margin:{ top:HDRH+4, left:ML, right:ML, bottom:BOT },
      headStyles:{ fillColor:DARK, textColor:WHT, fontSize:7, fontStyle:'bold', cellPadding:2.5 },
      bodyStyles:{ fontSize:7.5, cellPadding:2.5, textColor:DARK },
      alternateRowStyles:{ fillColor:ALTB },
      columnStyles:{ 0:{cellWidth:35,fontStyle:'bold'}, 1:{cellWidth:45}, 2:{cellWidth:20,halign:'center'}, 3:{cellWidth:22,halign:'center'}, 4:{cellWidth:14,halign:'center'}, 5:{cellWidth:18,halign:'center'}, 6:{cellWidth:20,halign:'center'} },
    });
    // Refill detail per hub
    const np = doc.getNumberOfPages();
    for (let p=1;p<=np;p++) { doc.setPage(p); drawHdr(p,np); drawFtr(); }
    doc.save('pharmavia_network_report_'+fmt(now,'yyyyMMdd')+'.pdf');
  };

  const handleAction = async () => {\n    setError(''); setSuccess('');\n    if (coordsInvalid) { setError("COORDINATE GPS NON VALIDE"); return; }\n    setIsLoading(true);
    try {
      if (editingPh) {
        if (form.isArchived !== editingPh.isArchived) {
           if (form.isArchived) await updatePharmacy(editingPh.id, { isArchived: true });
           else await restorePharmacy(editingPh.id);
        }
        await updatePharmacy(editingPh.id, { 
          name: form.name.trim(), address: form.addr.trim(), totalLicenses: Number(form.lic),
          lat: parseFloat(String(form.lat)), lng: parseFloat(String(form.lng)), 
          phone: form.phone.trim(), website: form.website.trim(), openingHours: form.openingHours.trim(), status: form.status
        });
        setSuccess("HUB AGGIORNATO");
      } else {
        await createPharmacy(form.name, form.addr, form.email, form.lic, parseFloat(String(form.lat)), parseFloat(String(form.lng)), form.phone, form.website, form.openingHours);
        setSuccess("PROVISIONING OK");
      }
      setTimeout(() => { setShowModal(false); resetForm(); }, 1000);
    } catch (e: any) { setError(e.message?.toUpperCase() || "ERRORE SALVATAGGIO"); }
    finally { setIsLoading(false); }
  };

  const handleRawCoordsChange = (val: string) => {
    setRawCoords(val);
    // Try splitting by comma first, then by space/semicolon
    let parts = val.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) {
      parts = val.split(/[;\s]+/).map(p => p.trim()).filter(Boolean);
    }
    
    if (parts.length >= 2) {
      const lt = parseFloat(parts[0]);
      const lg = parseFloat(parts[1]);
      if (!isNaN(lt) && !isNaN(lg)) { 
        setForm(prev => ({ ...prev, lat: lt, lng: lg })); 
        setCoordsInvalid(false); 
      } else {
        setCoordsInvalid(true);
      }
    } else {
      setCoordsInvalid(true);
    }
  };

  const resetForm = () => {
    setForm({ name: '', addr: '', email: '', lic: 50, lat: 44.4132, lng: 12.1971, phone: '', website: '', openingHours: JSON.stringify(DEFAULT_HOURS), isArchived: false, status: 'active' });
    setRawCoords('44.4132, 12.1971'); setCoordsInvalid(false); setEditingPh(null); setError(''); setSuccess('');
  };

  const startEdit = (p: PharmacyProfile) => {
    setEditingPh(p);
    setForm({
      name: p.name, addr: p.address, email: '', lic: p.totalLicenses,
      lat: p.lat, lng: p.lng, phone: p.phone || '', website: p.website || '', openingHours: p.openingHours || JSON.stringify(DEFAULT_HOURS),
      isArchived: p.isArchived || false, status: p.status || 'active'
    });
    setRawCoords(`${p.lat}, ${p.lng}`);
    setShowModal(true);
  };

  return (
    <div className="h-screen bg-brand-light flex overflow-hidden font-sans text-brand-dark">
      <aside className="w-72 bg-brand-dark flex flex-col p-6 space-y-10 shrink-0 shadow-xl">
        <div className="flex items-center space-x-3 px-2">
           <div className="w-10 h-10 bg-brand-primary rounded-xl flex items-center justify-center text-white shadow-lg shadow-brand-primary/20"><ShieldIcon size={22} /></div>
           <div><h2 className="text-xl font-display font-extrabold tracking-tight text-white">Master Hub</h2><p className="text-[9px] font-bold uppercase text-brand-primary mt-0.5 tracking-widest">Network Config</p></div>
        </div>
        <nav className="flex-1 space-y-1.5">
          <SidebarItem icon={LayoutDashboard} label="Network Hubs" active={activeTab === 'active'} onClick={() => setActiveTab('active')} count={activeHubs.length} />
          <SidebarItem icon={Users} label="Account Globali" active={activeTab === 'users'} onClick={() => setActiveTab('users')} count={registeredUsers?.length || 0} />
          <SidebarItem icon={Settings} label="Hub Config" active={activeTab === 'hub-config'} onClick={() => setActiveTab('hub-config')} />
          <SidebarItem icon={MapIcon} label="Geolocalizzazione" active={activeTab === 'map'} onClick={() => setActiveTab('map')} />
          <SidebarItem icon={Archive} label="Cestino Partner" active={activeTab === 'archive'} onClick={() => setActiveTab('archive')} count={archivedHubs.length} />
          <SidebarItem icon={BarChart3} label="Diagnostics & Reports" active={activeTab === 'diagnostics'} onClick={() => setActiveTab('diagnostics')} />
        </nav>
        <button onClick={logout} className="p-4 bg-white/5 rounded-xl text-white/60 flex items-center justify-center space-x-3 font-bold text-[11px] uppercase hover:bg-brand-warning hover:text-white transition-all"><LogOut size={16} /><span>Log Out</span></button>
      </aside>

      <main className="flex-1 overflow-y-auto bg-brand-light no-scrollbar relative">
        <header className="sticky top-0 z-[50] bg-white border-b border-slate-200 px-8 py-6 flex justify-between items-center shadow-sm">
           <div>
              <h1 className="text-2xl font-display font-extrabold text-brand-dark">{activeTab === 'diagnostics' ? 'System Analytics' : activeTab === 'map' ? 'Global Nodes' : activeTab === 'users' ? 'Identità' : activeTab === 'active' ? 'Network Hubs' : activeTab === 'hub-config' ? 'Hub Configuration' : 'Cestino'}</h1>
              <p className="text-[11px] font-bold uppercase text-slate-400 mt-0.5 tracking-wider">Master Control Panel • Realtime Sync</p>
           </div>
           <div className="flex items-center space-x-4">
              {(activeTab === 'active' || activeTab === 'archive') && (
                <div className="flex bg-slate-100 p-1 rounded-xl mr-2">
                  <button onClick={() => setViewMode('grid')} className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><LayoutGrid size={18}/></button>
                  <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><List size={18}/></button>
                </div>
              )}
              {activeTab === 'active' && (
                <button onClick={() => { resetForm(); setShowModal(true); }} className="px-6 py-3 bg-brand-primary text-white rounded-xl font-bold text-[13px] uppercase tracking-wider shadow-lg shadow-brand-primary/20 flex items-center space-x-2 hover:bg-brand-primary/90 active:scale-95 transition-all"><Plus size={18} strokeWidth={2.5} /><span>Provisioning</span></button>
              )}
              {activeTab === 'diagnostics' && (
                <button onClick={exportNetworkPDF} className="px-5 py-3 border border-slate-200 bg-white text-slate-600 rounded-xl font-bold text-[12px] uppercase tracking-wider flex items-center space-x-2 hover:bg-slate-50 transition-all shadow-sm"><Download size={16}/><span>Export PDF</span></button>
              )}
           </div>
        </header>

        <div className="p-8">
          {activeTab === 'diagnostics' && (
            <div className="space-y-8 animate-in fade-in duration-500">
               {/* Analytics Context Filter */}
               <div className="flex items-center space-x-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm max-w-2xl">
                  <Filter className="text-brand-primary" size={20} />
                  <select 
                    value={selectedPhId} 
                    onChange={e => setSelectedPhId(e.target.value)}
                    className="bg-transparent border-none outline-none font-display font-extrabold text-xl flex-1 text-brand-dark appearance-none cursor-pointer"
                  >
                    <option value="global">Report Globale Network</option>
                    {activeHubs.map(h => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
               </div>

               {/* Row 1 — 4 stat cards */}
               <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <StatCard icon={Users} label="Utenti Target" value={stats.totalUsers} color="emerald" />
                  <StatCard icon={CreditCard} label="Licenze Attive" value={`${stats.activeLicenses}/${stats.totalCapacity}`} color="amber" />
                  <StatCard icon={Mail} label="Inviti Pendenti" value={stats.invitedCount} color="amber" />
                  <StatCard icon={AlertCircle} label="Richieste Hub" value={stats.pendingHubRequests} color="blue" />
               </div>
               {/* Row 2 — 4 stat cards */}
               <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <StatCard icon={Activity} label="Aderenza Media" value={stats.adherence !== null ? `${stats.adherence}%` : 'N/D'} color="blue" />
                  <StatCard icon={Zap} label="Volume Refill" value={stats.refillsTotal} color="emerald" />
                  <StatCard icon={Building2} label="Hub Attivi" value={`${stats.activeHubs}/${activeHubs.length}`} color="emerald" />
                  <StatCard icon={ShieldAlert} label="Account Sospesi" value={stats.suspendedCount} color="amber" />
               </div>

               <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Pie chart — account distribution */}
                  <div className="bg-white p-8 rounded-xl border border-slate-200 space-y-6 shadow-sm">
                    <h3 className="font-display font-extrabold text-lg flex items-center space-x-3 text-brand-dark"><PieIcon size={20} className="text-brand-primary" /><span>Distribuzione Account</span></h3>
                    {roleChartData.length > 0 ? (
                      <>
                        <div className="h-[260px]">
                           <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                 <Pie data={roleChartData} innerRadius={55} outerRadius={95} paddingAngle={4} dataKey="value" label={({ name, value }) => `${value}`} labelLine={false}>
                                    {roleChartData.map((_, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="transparent" />)}
                                 </Pie>
                                 <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px', fontWeight: '600' }} />
                              </PieChart>
                           </ResponsiveContainer>
                        </div>
                        <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
                           {roleChartData.map((d, i) => (
                             <div key={i} className="flex items-center space-x-1.5">
                                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                                <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">{d.name}: <strong className="text-brand-dark">{d.value}</strong></span>
                             </div>
                           ))}
                        </div>
                      </>
                    ) : (
                      <div className="h-[260px] flex items-center justify-center text-slate-300 font-bold text-sm">Nessun dato disponibile</div>
                    )}
                  </div>

                  {/* Bar chart — licenses per hub */}
                  <div className="bg-white p-8 rounded-xl border border-slate-200 space-y-6 shadow-sm">
                    <h3 className="font-display font-extrabold text-lg flex items-center space-x-3 text-brand-dark"><BarChart3 size={20} className="text-brand-primary" /><span>Licenze per Hub</span></h3>
                    {perHubBreakdown.length > 0 ? (
                      <div className="h-[260px]">
                         <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={perHubBreakdown} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                               <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                               <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }} tickFormatter={v => v.length > 10 ? v.slice(0, 10) + '…' : v} />
                               <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                               <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px', fontWeight: '600' }} />
                               <Legend formatter={(v) => <span style={{ fontSize: 10, fontWeight: 700 }}>{v}</span>} />
                               <Bar dataKey="usedLicenses" name="Usate" fill="#10B981" radius={[4,4,0,0]} />
                               <Bar dataKey="totalLicenses" name="Capacità" fill="#e2e8f0" radius={[4,4,0,0]} />
                            </BarChart>
                         </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-[260px] flex items-center justify-center text-slate-300 font-bold text-sm">Nessun hub attivo</div>
                    )}
                  </div>
               </div>

               {/* Per-hub breakdown table */}
               {selectedPhId === 'global' && perHubBreakdown.length > 0 && (
                 <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                   <div className="px-6 py-4 border-b border-slate-100 flex items-center space-x-3">
                     <Database size={18} className="text-brand-primary" />
                     <h3 className="font-display font-extrabold text-base text-brand-dark">Breakdown per Hub</h3>
                   </div>
                   <div className="overflow-x-auto">
                     <table className="w-full text-left">
                       <thead className="bg-slate-50 border-b border-slate-200">
                         <tr>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider">Hub</th>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider text-center">Licenze</th>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider text-center">Attivi</th>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider text-center">Invitati</th>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider text-center">Refill</th>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider text-center">Aderenza</th>
                           <th className="px-6 py-3 text-[10px] font-bold uppercase text-slate-400 tracking-wider text-center">Stato</th>
                         </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-100">
                         {perHubBreakdown.map(hub => (
                           <tr key={hub.id} className="hover:bg-slate-50/50 transition-colors">
                             <td className="px-6 py-3 font-bold text-brand-dark text-sm">{hub.name}</td>
                             <td className="px-6 py-3 text-center">
                               <div className="flex items-center justify-center space-x-1">
                                 <span className="font-bold text-brand-primary">{hub.usedLicenses}</span>
                                 <span className="text-slate-300">/</span>
                                 <span className="text-slate-400 text-sm">{hub.totalLicenses}</span>
                               </div>
                               <div className="mt-1 w-16 mx-auto h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                 <div className="h-full bg-brand-primary rounded-full" style={{ width: `${hub.totalLicenses > 0 ? (hub.usedLicenses / hub.totalLicenses) * 100 : 0}%` }} />
                               </div>
                             </td>
                             <td className="px-6 py-3 text-center font-bold text-sm text-slate-700">{hub.activePatients}</td>
                             <td className="px-6 py-3 text-center">
                               {hub.invited > 0 ? (
                                 <span className="px-2 py-0.5 bg-amber-50 text-amber-600 rounded-full text-[10px] font-bold border border-amber-100">{hub.invited}</span>
                               ) : (
                                 <span className="text-slate-300 text-sm">—</span>
                               )}
                             </td>
                             <td className="px-6 py-3 text-center font-bold text-sm text-slate-700">{hub.refills}</td>
                             <td className="px-6 py-3 text-center">
                               <span className={`font-bold text-sm ${hub.adherence === null ? 'text-slate-300' : hub.adherence >= 80 ? 'text-emerald-600' : hub.adherence >= 60 ? 'text-amber-500' : 'text-rose-500'}`}>{hub.adherence !== null ? hub.adherence+'%' : 'N/D'}</span>
                             </td>
                             <td className="px-6 py-3 text-center">
                               <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${hub.status === 'suspended' ? 'bg-brand-warning/10 text-brand-warning' : 'bg-emerald-50 text-emerald-600'}`}>{hub.status === 'suspended' ? 'Sospeso' : 'Attivo'}</span>
                             </td>
                           </tr>
                         ))}
                       </tbody>
                     </table>
                   </div>
                 </div>
               )}
            </div>
          )}

          {activeTab === 'active' && (
            <div className="space-y-6 animate-in fade-in duration-300">
               {viewMode === 'grid' ? (
                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                   {activeHubs.map(p => (
                     <div key={p.id} className={`p-6 rounded-xl bg-white border ${p.status === 'suspended' ? 'border-brand-warning/30' : 'border-slate-200'} flex flex-col justify-between h-52 hover:border-brand-primary/50 transition-all shadow-sm group relative overflow-hidden`}>
                        {p.status === 'suspended' && <div className="absolute top-4 right-4 px-2 py-0.5 bg-brand-warning text-[10px] font-bold text-white rounded-full uppercase tracking-wider">Sospesa</div>}
                        <div>
                          <div className="flex items-center space-x-3 mb-4">
                             <div className={`w-10 h-10 rounded-xl ${p.status === 'suspended' ? 'bg-brand-warning' : 'bg-brand-primary'} flex items-center justify-center text-white shadow-sm`}><ShoppingBag size={18} /></div>
                             <div><h4 className="text-lg font-display font-extrabold text-brand-dark leading-tight truncate max-w-[140px]">{p.name}</h4><p className="text-[11px] font-bold text-slate-400 uppercase truncate max-w-[140px] tracking-tight">{p.address}</p></div>
                          </div>
                          <div className="flex items-center space-x-2">
                             <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-brand-primary" style={{ width: `${(p.usedLicenses/p.totalLicenses)*100}%` }} /></div>
                             <span className="text-[11px] font-bold text-slate-400">{p.usedLicenses}/{p.totalLicenses}</span>
                          </div>
                        </div>
                        <div className="mt-4 pt-4 border-t border-slate-50 flex justify-end">
                           <button onClick={() => startEdit(p)} className="p-2.5 bg-slate-50 text-slate-400 rounded-lg hover:text-brand-primary transition-colors"><Edit2 size={16}/></button>
                        </div>
                     </div>
                   ))}
                 </div>
               ) : (
                 <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                   <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b border-slate-200">
                         <tr>
                           <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Partner</th>
                           <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-center">Capacità</th>
                           <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-right">Edit</th>
                         </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeHubs.map(p => (
                          <tr key={p.id} className="hover:bg-slate-50/50 transition-all group">
                             <td className="px-6 py-4">
                               <div className="flex items-center space-x-4">
                                 <div className={`w-10 h-10 rounded-xl ${p.status === 'suspended' ? 'bg-brand-warning/10 text-brand-warning' : 'bg-brand-primary/10 text-brand-primary'} flex items-center justify-center font-bold text-lg`}>{p.name.charAt(0)}</div>
                                 <div><p className="font-bold text-brand-dark group-hover:text-brand-primary transition-colors leading-tight">{p.name}</p><p className="text-[11px] font-bold text-slate-400 uppercase tracking-tight">{p.address}</p></div>
                               </div>
                             </td>
                             <td className="px-6 py-4 text-center font-bold text-brand-dark">{p.usedLicenses}/{p.totalLicenses}</td>
                             <td className="px-6 py-4 text-right"><button onClick={() => startEdit(p)} className="p-2.5 bg-slate-50 text-slate-400 rounded-lg hover:text-brand-primary transition-colors"><Edit2 size={16}/></button></td>
                          </tr>
                        ))}
                      </tbody>
                   </table>
                 </div>
               )}
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-8 animate-in fade-in duration-500">
               {/* Search + role filter */}
               <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                 <div className="flex items-center space-x-3 bg-white p-4 rounded-xl border border-slate-200 flex-1 shadow-sm group">
                   <Search className="text-slate-300 group-focus-within:text-brand-primary transition-colors" size={20} />
                   <input placeholder="Filtra per email, nome..." value={userSearch} onChange={e => setUserSearch(e.target.value)} className="bg-transparent border-none outline-none font-bold text-lg flex-1 text-brand-dark" />
                 </div>
                 <div className="flex items-center space-x-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm">
                   {([
                     { key: 'all', label: 'Tutti' },
                     { key: 'patients', label: 'Pazienti' },
                     { key: 'caregivers', label: 'Caregiver' },
                     { key: 'admins', label: 'Farmacisti' },
                     { key: 'invited', label: 'Invitati' },
                   ] as const).map(f => (
                     <button key={f.key} onClick={() => setUserRoleFilter(f.key)} className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${userRoleFilter === f.key ? 'bg-brand-primary text-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>{f.label}</button>
                   ))}
                 </div>
               </div>

               <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                 <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                       <tr>
                         <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Identità</th>
                         <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-center">Ruolo</th>
                         <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-center">Stato Account</th>
                         <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-right">Moderazione</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                       {registeredUsers
                         .filter(u => {
                           const matchText = u.name.toLowerCase().includes(userSearch.toLowerCase()) || u.email.toLowerCase().includes(userSearch.toLowerCase());
                           if (!matchText) return false;
                           if (userRoleFilter === 'patients') return u.role === UserRole.BASE_PATIENT || u.role === UserRole.HUB_PATIENT;
                           if (userRoleFilter === 'caregivers') return u.role === UserRole.CAREGIVER;
                           if (userRoleFilter === 'admins') return u.role === UserRole.PHARMACY_ADMIN;
                           if (userRoleFilter === 'invited') return u.registrationStatus === 'invited';
                           return true;
                         })
                         .map(u => {
                           const regStatus = u.registrationStatus;
                           const isSuspended = u.status === 'suspended';
                           let statusBadge: React.ReactNode;
                           if (isSuspended) {
                             statusBadge = <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-rose-50 text-rose-500 rounded-full border border-rose-100 text-[9px] font-black uppercase tracking-wider"><Ban size={9} className="mr-0.5" />Sospeso</span>;
                           } else if (regStatus === 'invited') {
                             statusBadge = <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-amber-50 text-amber-600 rounded-full border border-amber-100 text-[9px] font-black uppercase tracking-wider"><Mail size={9} className="mr-0.5 animate-pulse" />Invito Inviato</span>;
                           } else if (regStatus === 'provisioned') {
                             statusBadge = <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-orange-50 text-orange-500 rounded-full border border-orange-100 text-[9px] font-black uppercase tracking-wider"><Clock size={9} className="mr-0.5 animate-pulse" />Config. Avvio</span>;
                           } else {
                             statusBadge = <span className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-full border border-emerald-100 text-[9px] font-black uppercase tracking-wider"><Check size={9} className="mr-0.5" />Attivo</span>;
                           }
                           return (
                             <tr key={u.id} className={`hover:bg-slate-50/50 transition-all group ${isSuspended ? 'opacity-60' : ''}`}>
                                  <td className="px-6 py-4">
                                    <div className="flex items-center space-x-4">
                                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg shadow-sm ${isSuspended ? 'bg-rose-50 text-rose-400' : regStatus === 'invited' ? 'bg-amber-50 text-amber-500' : regStatus === 'provisioned' ? 'bg-orange-50 text-orange-400' : 'bg-brand-primary/10 text-brand-primary'}`}>{u.name?.charAt(0)?.toUpperCase() || '?'}</div>
                                      <div>
                                        <p className="font-bold text-brand-dark leading-tight">{u.name}</p>
                                        <p className="text-[11px] font-bold text-slate-400 mt-0.5 tracking-tight">{u.email}</p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-6 py-4 text-center">
                                    <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${u.role === UserRole.SUPER_ADMIN ? 'bg-brand-secondary/10 text-brand-secondary' : u.role === UserRole.PHARMACY_ADMIN ? 'bg-purple-100 text-purple-600' : u.role === UserRole.CAREGIVER ? 'bg-blue-100 text-blue-600' : 'bg-brand-primary/10 text-brand-primary'}`}>{u.role}</span>
                                  </td>
                                  <td className="px-6 py-4 text-center">{statusBadge}</td>
                                  <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end space-x-2">
                                    <button
                                      onClick={() => { setEditingUserId(u.id); setEditUserForm({ name: u.name||'', phone: u.phone||'', taxCode: (u as any).taxCode||'', role: u.role }); setUserEditError(''); }}
                                      className="px-3 py-2 bg-slate-50 border border-slate-200 text-slate-400 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-brand-primary/10 hover:text-brand-primary transition-all active:scale-95"
                                    ><Edit2 size={14} /></button>
                                    <button onClick={() => suspendUser(u.id, u.status !== 'suspended')} className={`px-4 py-2 rounded-lg transition-all font-bold text-[10px] uppercase tracking-wider ${u.status === 'suspended' ? 'bg-brand-primary text-white shadow-sm' : 'bg-brand-warning/10 text-brand-warning border border-brand-warning/20'}`}>{u.status === 'suspended' ? 'Riattiva' : 'Sospendi'}</button>
                                    </div>
                                  </td>
                             </tr>
                           );
                         })}
                    </tbody>
                 </table>
               </div>
            </div>
          )}

          {activeTab === 'map' && (
            <div className="h-[600px] rounded-xl overflow-hidden border border-slate-200 shadow-sm relative bg-slate-50">
               <div id="master-map" className="h-full w-full" />
               <button onClick={() => fetchInitialData()} className="absolute bottom-6 right-6 z-[1000] p-3 bg-brand-primary text-white rounded-xl shadow-lg hover:bg-brand-primary/90 active:scale-90 transition-all"><RefreshCw size={20} /></button>
            </div>
          )}

          {activeTab === 'hub-config' && (
            <div className="space-y-6 animate-in fade-in duration-500">
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-bold text-amber-700 flex items-center space-x-3">
                <ShieldAlert size={16} className="shrink-0" />
                <span>Sezione tecnica riservata al Super Admin. Configura integrazioni, webhook gestionali e consegne per ciascun hub partner.</span>
              </div>
              {activeHubs.map(hub => {
                const f = hubIntForms[hub.id] || { webhookUrl: '', supportsDelivery: false, deliveryRadius: 5 };
                const wRes = webhookResults[hub.id];
                return (
                  <div key={hub.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="w-9 h-9 bg-brand-primary/10 text-brand-primary rounded-xl flex items-center justify-center font-black text-lg">{hub.name.charAt(0)}</div>
                        <div>
                          <p className="font-display font-extrabold text-brand-dark">{hub.name}</p>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">{hub.address}</p>
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase ${hub.status === 'suspended' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>{hub.status === 'suspended' ? 'Sospeso' : 'Attivo'}</span>
                    </div>
                    <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center space-x-2"><Truck size={13}/><span>Consegne a Domicilio</span></h4>
                        <label className="flex items-center justify-between cursor-pointer">
                          <div>
                            <p className="text-sm font-bold text-brand-dark">Supporta Consegne</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">Abilita richieste di consegna per questo hub</p>
                          </div>
                          <button
                            onClick={() => setHubIntForms(prev => ({ ...prev, [hub.id]: { ...f, supportsDelivery: !f.supportsDelivery } }))}
                            className={`relative w-12 h-6 rounded-full transition-all ${f.supportsDelivery ? 'bg-brand-primary' : 'bg-slate-200'}`}
                          >
                            <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${f.supportsDelivery ? 'left-7' : 'left-1'}`} />
                          </button>
                        </label>
                        {f.supportsDelivery && (
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Raggio di Consegna (km)</label>
                            <input type="number" min="1" max="100" value={f.deliveryRadius}
                              onChange={e => setHubIntForms(prev => ({ ...prev, [hub.id]: { ...f, deliveryRadius: Number(e.target.value) } }))}
                              className="w-full p-3 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:border-brand-primary bg-slate-50"
                            />
                          </div>
                        )}
                      </div>
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center space-x-2"><Link2 size={13}/><span>Integrazione Webhook</span></h4>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-black uppercase text-slate-400 tracking-wider">URL Webhook Gestionale</label>
                          <input type="url" placeholder="https://gestionale.farmacia.it/webhook"
                            value={f.webhookUrl}
                            onChange={e => setHubIntForms(prev => ({ ...prev, [hub.id]: { ...f, webhookUrl: e.target.value } }))}
                            className="w-full p-3 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:border-brand-primary bg-slate-50"
                          />
                          <p className="text-[9px] text-slate-400">POST JSON inviato ad ogni cambio di stato refill.</p>
                        </div>
                        {f.webhookUrl && (
                          <button onClick={() => handleTestWebhook(hub.id)} disabled={webhookTestId === hub.id}
                            className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center space-x-2 transition-all border ${wRes === 'ok' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : wRes === 'err' ? 'bg-rose-50 text-rose-500 border-rose-200' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}
                          >
                            {webhookTestId === hub.id ? <Loader2 size={12} className="animate-spin"/> : <Zap size={12}/>}
                            <span>{wRes === 'ok' ? 'OK ✓' : wRes === 'err' ? 'Fallito ✗' : 'Testa Webhook'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="px-6 pb-5 border-t border-slate-100 pt-4">
                      <button onClick={() => handleSaveHubIntegration(hub.id)} disabled={savingHubId === hub.id}
                        className="px-6 py-3 bg-brand-primary text-white rounded-xl font-bold text-[12px] uppercase tracking-wider flex items-center space-x-2 hover:bg-brand-primary/90 disabled:opacity-50 active:scale-95 transition-all"
                      >
                        {savingHubId === hub.id ? <Loader2 size={14} className="animate-spin"/> : <Check size={14}/>}
                        <span>Salva Configurazione</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              {activeHubs.length === 0 && <div className="py-32 text-center opacity-20 font-display font-extrabold text-2xl italic text-slate-300">Nessun Hub Attivo</div>}
            </div>
          )}

          {activeTab === 'archive' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-in fade-in duration-300">
               {archivedHubs.map(p => (
                  <div key={p.id} className="p-6 rounded-xl bg-white border border-brand-warning/20 flex flex-col justify-between h-52 transition-all shadow-sm group">
                     <div>
                        <div className="flex items-center space-x-3 mb-4">
                           <div className="w-10 h-10 rounded-xl bg-brand-warning/10 flex items-center justify-center text-brand-warning shadow-sm"><Archive size={18} /></div>
                           <div><h4 className="text-lg font-display font-extrabold text-brand-dark leading-tight truncate">{p.name}</h4><p className="text-[11px] font-bold text-slate-400 uppercase truncate tracking-tight">{p.address}</p></div>
                        </div>
                     </div>
                     <div className="mt-4 pt-4 border-t border-slate-50 flex justify-end">
                        <button onClick={() => startEdit(p)} className="p-2.5 bg-slate-50 text-slate-400 rounded-lg hover:text-brand-primary transition-colors"><RotateCcw size={16}/></button>
                     </div>
                  </div>
               ))}
               {archivedHubs.length === 0 && <div className="col-span-full py-40 text-center opacity-30 font-display font-extrabold text-2xl italic text-slate-300">Cestino Vuoto</div>}
            </div>
          )}
        </div>
      </main>

      {showModal && (
        <div className="fixed inset-0 z-[100] bg-brand-dark/80 flex items-center justify-center p-8 backdrop-blur-md animate-in zoom-in duration-200">
           <div className="w-full max-w-2xl bg-white rounded-xl p-8 border border-slate-200 space-y-8 max-h-[95vh] overflow-y-auto no-scrollbar shadow-2xl">
              <div className="flex justify-between items-start">
                 <div>
                    <h3 className="text-2xl font-display font-extrabold text-brand-dark tracking-tight">{editingPh ? 'Update Hub' : 'Network Provisioning'}</h3>
                    <p className="text-[11px] font-bold text-brand-primary uppercase mt-0.5 tracking-wider">Master Config Network</p>
                 </div>
                 <button onClick={() => { setShowModal(false); resetForm(); }} className="p-2 bg-slate-50 text-slate-400 rounded-full hover:bg-slate-100 transition-colors"><X size={24} /></button>
              </div>
              
              {error && <div className="p-4 bg-brand-warning/10 text-brand-warning rounded-xl text-[11px] font-bold uppercase tracking-wider text-center border border-brand-warning/20">{error}</div>}
              {success && <div className="p-4 bg-brand-primary/10 text-brand-primary rounded-xl text-[11px] font-bold uppercase tracking-wider text-center border border-brand-primary/20 flex items-center justify-center space-x-2"><Check size={18}/><span>{success}</span></div>}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                 <div className="space-y-5">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Anagrafica Hub</label>
                    <input placeholder="Nome Farmacia *" value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-brand-primary transition-all" />
                    <input placeholder="Indirizzo Sede *" value={form.addr} onChange={e => setForm({...form, addr: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-brand-primary transition-all" />
                    <div className="grid grid-cols-2 gap-4">
                       <input placeholder="Telefono" value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-xs outline-none focus:border-brand-primary" />
                       <input placeholder="Sito Web" value={form.website} onChange={e => setForm({...form, website: e.target.value})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-xs outline-none focus:border-brand-primary" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Orari di Apertura</label>
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                        <HoursEditor value={form.openingHours} onChange={v => setForm({...form, openingHours: v})} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold uppercase text-slate-400 ml-1 tracking-wider">Geo GPS (Lat, Lng)</label>
                      <input placeholder="44.4132, 12.1971 *" value={rawCoords} onChange={e => handleRawCoordsChange(e.target.value)} className={`w-full p-4 bg-slate-50 border ${coordsInvalid ? 'border-brand-warning/50' : 'border-slate-200'} rounded-xl text-brand-primary text-sm font-bold outline-none focus:border-brand-primary transition-colors`} />
                    </div>
                 </div>

                 <div className="space-y-5">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Access Protocol</label>
                    {!editingPh ? (
                      <>
                        <input placeholder="Master Email Hub *" value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-sm outline-none focus:border-brand-primary transition-all" />
                        <div className="p-3 bg-brand-primary/5 border border-brand-primary/20 rounded-xl">
                          <p className="text-[10px] font-bold text-brand-primary/70 leading-relaxed">✉️ L&apos;admin riceverà una email di invito brandizzata PharmaVia per impostare la propria password e attivare il profilo.</p>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                          <label className="text-[9px] font-bold uppercase text-slate-400 mb-3 block tracking-wider">System Safety</label>
                          <div className="grid grid-cols-1 gap-2">
                             <button onClick={() => setForm({...form, isArchived: !form.isArchived})} className={`w-full p-3 rounded-lg flex items-center justify-between font-bold text-[10px] uppercase tracking-wider transition-all ${form.isArchived ? 'bg-brand-primary/10 text-brand-primary' : 'bg-brand-warning/10 text-brand-warning'}`}>
                                <span>{form.isArchived ? 'Ripristina Hub' : 'Archivia (Bin)'}</span>
                                {form.isArchived ? <RotateCcw size={16} /> : <Archive size={16} />}
                             </button>
                             <button onClick={async () => { try { await suspendPharmacy(editingPh.id, form.status !== 'suspended'); setForm({...form, status: form.status === 'suspended' ? 'active' : 'suspended'}); } catch(e){} }} className={`w-full p-3 rounded-lg flex items-center justify-between font-bold text-[10px] uppercase tracking-wider transition-all ${form.status === 'suspended' ? 'bg-brand-warning text-white shadow-md' : 'bg-brand-warning/10 text-brand-warning border border-brand-warning/20'}`}>
                                <span>{form.status === 'suspended' ? 'Hub Sospeso' : 'Sospendi Hub'}</span>
                                {form.status === 'suspended' ? <Power size={16} /> : <Ban size={16} />}
                             </button>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="pt-2 space-y-2">
                       <div className="flex justify-between items-center px-1">
                          <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Licenze</label>
                          <input type="number" min="1" max="5000" value={form.lic} onChange={e => setForm({...form, lic: parseInt(e.target.value) || 1})} className="w-24 p-2 bg-slate-50 border border-slate-200 rounded-xl text-brand-primary text-center font-bold text-lg outline-none focus:border-brand-primary" />
                       </div>
                    </div>
                 </div>
              </div>

              <div className="pt-6 border-t border-slate-100">
                <button disabled={isLoading || coordsInvalid} onClick={handleAction} className="w-full py-4 bg-brand-primary text-white rounded-xl font-bold text-lg shadow-lg shadow-brand-primary/20 flex items-center justify-center space-x-3 active:scale-95 disabled:opacity-30 transition-all">
                  {isLoading ? <Loader2 className="animate-spin w-6 h-6" /> : <Save size={24} />}
                  <span>{editingPh ? 'Conferma Update' : 'Esegui Provisioning'}</span>
                </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

const SidebarItem = ({ icon: Icon, label, active, onClick, count }: any) => (
  <button onClick={onClick} className={`w-full p-4 rounded-xl flex items-center justify-between transition-all group ${active ? 'bg-brand-primary text-white shadow-lg shadow-brand-primary/20' : 'text-white/50 hover:bg-white/5 hover:text-white'}`}>
    <div className="flex items-center space-x-3"><Icon size={20} strokeWidth={active ? 2.5 : 2} /><span className={`font-bold text-[11px] uppercase tracking-wider ${active ? 'opacity-100' : 'opacity-80'}`}>{label}</span></div>
    {count > 0 && <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${active ? 'bg-white text-brand-primary' : 'bg-brand-primary text-white shadow-sm'}`}>{count}</span>}
  </button>
);

const StatCard = ({ icon: Icon, label, value, color }: any) => (
  <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-4 shadow-sm hover:shadow-md transition-all group">
     <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color === 'emerald' ? 'bg-brand-primary/10 text-brand-primary' : color === 'blue' ? 'bg-brand-secondary/10 text-brand-secondary' : 'bg-brand-warning/10 text-brand-warning'} shadow-sm`}><Icon size={20} strokeWidth={2.5} /></div>
     <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">{label}</p>
        <p className="text-2xl font-display font-extrabold text-brand-dark group-hover:text-brand-primary transition-colors">{value}</p>
     </div>
  </div>
);

const HoursEditor: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const hours = parseHoursData(value);
  const set = (day: DayKey, field: keyof DayHours, val: any) =>
    onChange(JSON.stringify({ ...hours, [day]: { ...hours[day], [field]: val } }));
  const addSlot = (day: DayKey) =>
    onChange(JSON.stringify({ ...hours, [day]: { ...hours[day], from2: '15:30', to2: '19:30' } }));
  const removeSlot = (day: DayKey) => {
    const d = hours[day];
    onChange(JSON.stringify({ ...hours, [day]: { open: d.open, from: d.from, to: d.to } }));
  };
  return (
    <div className="space-y-1.5">
      {WEEK_DAYS.map(({ key, label }) => {
        const d = hours[key];
        const hasSlot2 = d.from2 != null;
        return (
          <div key={key} className="space-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-black uppercase text-slate-400 w-7 shrink-0">{label}</span>
              <button
                type="button"
                onClick={() => set(key, 'open', !d.open)}
                className={`w-[58px] shrink-0 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${d.open ? 'bg-brand-primary/15 text-brand-primary' : 'bg-slate-100 text-slate-400'}`}
              >
                {d.open ? 'Aperto' : 'Chiuso'}
              </button>
              {d.open ? (
                <>
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    <input type="time" value={d.from} onChange={e => set(key, 'from', e.target.value)}
                      className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-brand-primary" />
                    <span className="text-slate-300 text-xs shrink-0">→</span>
                    <input type="time" value={d.to} onChange={e => set(key, 'to', e.target.value)}
                      className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-brand-primary" />
                  </div>
                  {!hasSlot2 && (
                    <button type="button" onClick={() => addSlot(key)} title="Aggiungi secondo orario"
                      className="shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-xs font-black hover:bg-brand-primary/20 hover:text-brand-primary transition-all">+</button>
                  )}
                </>
              ) : (
                <span className="text-[10px] text-slate-300 italic">—</span>
              )}
            </div>
            {d.open && hasSlot2 && (
              <div className="flex items-center gap-2 min-w-0 pl-9">
                <span className="text-[9px] font-black text-slate-300 shrink-0 w-[58px] text-center">pausa</span>
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <input type="time" value={d.from2 || ''} onChange={e => set(key, 'from2', e.target.value)}
                    className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-brand-primary" />
                  <span className="text-slate-300 text-xs shrink-0">→</span>
                  <input type="time" value={d.to2 || ''} onChange={e => set(key, 'to2', e.target.value)}
                    className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-brand-primary" />
                </div>
                <button type="button" onClick={() => removeSlot(key)} title="Rimuovi secondo orario"
                  className="shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-xs font-black hover:bg-rose-500/20 hover:text-rose-500 transition-all">−</button>
              </div>
            )}
          </div>
        );
      })}

      {/* ── User Edit Modal ──────────────────────────────────────────────── */}
      {editingUserId && (() => {
        const u = registeredUsers.find(x => x.id === editingUserId);
        if (!u) return null;
        return (
          <div className="fixed inset-0 z-[200] bg-brand-dark/80 flex items-center justify-center p-8 backdrop-blur-md animate-in zoom-in duration-200">
            <div className="w-full max-w-md bg-white rounded-2xl p-8 border border-slate-200 space-y-6 shadow-2xl">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xl font-display font-extrabold text-brand-dark">Modifica Utente</h3>
                  <p className="text-[11px] font-bold text-brand-primary uppercase mt-0.5 tracking-wider">{u.email}</p>
                </div>
                <button onClick={() => setEditingUserId(null)} className="p-2 bg-slate-50 rounded-full text-slate-400 hover:bg-slate-100"><X size={20}/></button>
              </div>
              {userEditError && <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-[11px] font-bold">{userEditError}</div>}
              <div className="space-y-4">
                {[
                  { label: 'Nome e Cognome', field: 'name' as const, type: 'text', extra: '' },
                  { label: 'Telefono', field: 'phone' as const, type: 'tel', extra: '' },
                  { label: 'Codice Fiscale', field: 'taxCode' as const, type: 'text', extra: 'font-mono tracking-widest' },
                ].map(({ label, field, type, extra }) => (
                  <div key={field} className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-wider">{label}</label>
                    <input type={type} value={editUserForm[field]}
                      onChange={e => setEditUserForm(f => ({ ...f, [field]: field === 'taxCode' ? e.target.value.toUpperCase() : e.target.value }))}
                      className={`w-full p-3.5 rounded-xl border border-slate-200 outline-none focus:border-brand-primary font-semibold text-sm bg-slate-50 ${extra}`} />
                  </div>
                ))}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Ruolo</label>
                  <select value={editUserForm.role} onChange={e => setEditUserForm(f => ({...f, role: e.target.value}))}
                    className="w-full p-3.5 rounded-xl border border-slate-200 outline-none focus:border-brand-primary font-semibold text-sm bg-slate-50">
                    <option value="BASE_PATIENT">BASE_PATIENT</option>
                    <option value="HUB_PATIENT">HUB_PATIENT</option>
                    <option value="CAREGIVER">CAREGIVER</option>
                    <option value="PHARMACY_ADMIN">PHARMACY_ADMIN</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                  <p className="text-[9px] text-amber-600 px-1 font-bold">⚠ Il cambio di ruolo è immediato e cambia i permessi dell'utente.</p>
                </div>
              </div>
              <button onClick={handleSaveUser} disabled={isSavingUser}
                className="w-full py-3.5 bg-brand-primary text-white rounded-xl font-bold text-[12px] uppercase tracking-wider flex items-center justify-center space-x-2 disabled:opacity-50 active:scale-95 transition-all"
              >
                {isSavingUser ? <Loader2 size={16} className="animate-spin"/> : <Check size={16}/>}
                <span>Salva Modifiche</span>
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default AdminDashboard;