
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { usePharmaviaStore } from '../store';
import { 
  Users, ShoppingBag, Package, LogOut, LayoutDashboard, Search, Activity, Plus, TrendingUp, CreditCard, UserPlus, 
  X, Loader2, Edit2, Trash2, Mail, Check, ImageIcon, FileText, Send, Upload, ExternalLink, RefreshCcw, Lock, Save,
  Star, Lock as LockIcon, Globe, PieChart as PieIcon, BarChart3, Camera, ShieldCheck, UserMinus, AlertTriangle,
  Bell, CheckCircle2, XCircle, UserCheck, Phone, Clock, Truck, MapPin, Settings, Zap, WifiOff, Link2, ToggleLeft, ToggleRight,
  Smartphone, Copy, QrCode, BellRing
} from 'lucide-react';
import { format } from 'date-fns';
import { it } from 'date-fns/locale/it';
import ThemeToggle from '../components/ThemeToggle';
import NotificationCenter from '../components/NotificationCenter';
import { UserRole, DoseStatus, PharmacyOffer, RefillRequest } from '../types';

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

const PharmacyDashboard: React.FC = () => {
  const { 
    currentUser, logout, pharmacies, refillRequests, fetchInitialData,
    updateRefillStatus, deleteRefillRequest, assignLicense, registeredUsers, patientLicenses, 
    revokeLicense, offers, addOffer, updateOffer, deleteOffer, doses,
    hubRequests, approveHubAccess, rejectHubAccess, settings,
    notifications, markNotificationAsRead, clearNotifications, setToast, updateHubPatient
  } = usePharmaviaStore();
  
  const [activeTab, setActiveTab] = useState<'overview' | 'refills' | 'licenses' | 'marketing' | 'integration'>('overview');
  const [licenseSearch, setLicenseSearch] = useState('');

  // Force refresh on mount to ensure data is up to date
  React.useEffect(() => {
    fetchInitialData(true);
  }, []);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  
  const [offerForm, setOfferForm] = useState({ title: '', desc: '', isPrivate: false, link: '', imageUrl: '', imageFit: 'cover' as 'cover' | 'contain', imageCropY: 50 });
  const [confirmingDeleteOfferId, setConfirmingDeleteOfferId] = useState<string | null>(null);
  const [provisionForm, setProvisionForm] = useState({ email: '', name: '', phone: '', taxCode: '', loyaltyCardNumber: '' });
  const [settingsForm, setSettingsForm] = useState({ phone: '', website: '', openingHours: '' });
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [isOfferSaving, setIsOfferSaving] = useState(false);
  const [isSettingsSaving, setIsSettingsSaving] = useState(false);
  const [provisionError, setProvisionError] = useState('');
  const [refillSubTab, setRefillSubTab] = useState<'active' | 'archive'>('active');
  const [refillSearch, setRefillSearch] = useState('');
  // Edit hub patient
  const [editingPatientId, setEditingPatientId] = useState<string | null>(null);
  const [editPatientForm, setEditPatientForm] = useState({ phone: '', loyaltyCardNumber: '' });
  const [isSavingPatient, setIsSavingPatient] = useState(false);
  
  // Mobile detection
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  // Integration / delivery settings
  const [showIntegrationPanel, setShowIntegrationPanel] = useState(false);
  const [integrationForm, setIntegrationForm] = useState({ webhookUrl: '', supportsDelivery: false, deliveryRadius: 5 });
  const [isSavingIntegration, setIsSavingIntegration] = useState(false);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [webhookTestResult, setWebhookTestResult] = useState<'success' | 'error' | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const myPharmacy = useMemo(() => {
    return pharmacies.find(p => p.adminId === currentUser?.id || (currentUser?.pharmacyId && p.id === currentUser.pharmacyId));
  }, [pharmacies, currentUser]);

  const myActiveLicenses = useMemo(() => {
    if (!myPharmacy) return [];
    return patientLicenses.filter(l => l.pharmacyId === myPharmacy.id);
  }, [patientLicenses, myPharmacy]);

  const myPatients = useMemo(() => {
    if (!myPharmacy || !currentUser) return [];
    const activeEmails = new Set(myActiveLicenses.map(l => l.patientEmail.toLowerCase()));
    return registeredUsers.filter(u => 
      (u.pharmacyId === myPharmacy.id || activeEmails.has(u.email.toLowerCase())) && 
      u.id !== currentUser.id
    );
  }, [registeredUsers, myPharmacy, currentUser, myActiveLicenses]);

  const pendingRequests = useMemo(() => {
    if (!myPharmacy) return [];
    return hubRequests.filter(r => r.pharmacyId === myPharmacy.id && r.status === 'pending');
  }, [hubRequests, myPharmacy]);

  const activeRefills = useMemo(() => {
    if (!myPharmacy) return [];
    return refillRequests
      .filter(r => r.pharmacyId === myPharmacy.id && (r.status === 'PENDING' || r.status === 'READY'))
      .filter(r => 
        r.patientName.toLowerCase().includes(refillSearch.toLowerCase()) || 
        r.medicationName.toLowerCase().includes(refillSearch.toLowerCase())
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [refillRequests, myPharmacy, refillSearch]);

  const archivedRefills = useMemo(() => {
    if (!myPharmacy) return [];
    return refillRequests
      .filter(r => r.pharmacyId === myPharmacy.id && (r.status === 'PICKED_UP' || r.status === 'CANCELLED'))
      .filter(r => 
        r.patientName.toLowerCase().includes(refillSearch.toLowerCase()) || 
        r.medicationName.toLowerCase().includes(refillSearch.toLowerCase())
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [refillRequests, myPharmacy, refillSearch]);

  const stats = useMemo(() => {
    if (!myPharmacy) return { adherence: 0, totalPatients: 0, pendingRefills: 0, licenseUsage: 0, totalLicenses: 0, totalRefills: 0 };
    const myPatientsIds = new Set(myPatients.map(p => p.id));
    const myDoses = doses.filter(d => myPatientsIds.has(d.patientId));
    const taken = myDoses.filter(d => d.status === DoseStatus.TAKEN).length;
    const adherence = myDoses.length > 0 ? Math.round((taken / myDoses.length) * 100) : 100;
    
    const myAllRefills = refillRequests.filter(r => r.pharmacyId === myPharmacy.id);
    const totalRefills = myAllRefills.length;

    return {
      adherence,
      totalPatients: myPatients.length,
      pendingRefills: activeRefills.filter(r => r.status === 'PENDING').length,
      licenseUsage: myActiveLicenses.length,
      totalLicenses: myPharmacy.totalLicenses || 0,
      totalRefills
    };
  }, [myPharmacy, myPatients, doses, activeRefills, myActiveLicenses, refillRequests]);

  // Populate integration form when pharmacy data loads
  useEffect(() => {
    if (myPharmacy) {
      setIntegrationForm({
        webhookUrl: myPharmacy.webhookUrl || '',
        supportsDelivery: myPharmacy.supportsDelivery || false,
        deliveryRadius: myPharmacy.deliveryRadius || 5,
      });
    }
  }, [myPharmacy?.id]);

  const handleProvisioning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myPharmacy) return;
    setProvisionError('');
    setIsProvisioning(true);
    const res = await assignLicense(
      myPharmacy.id,
      provisionForm.email,
      provisionForm.name,
      provisionForm.phone,
      provisionForm.taxCode,
      provisionForm.loyaltyCardNumber
    );
    if (res.success) {
      setShowProvisionModal(false);
      setProvisionForm({ email: '', name: '', phone: '', taxCode: '', loyaltyCardNumber: '' });
      await fetchInitialData();
    } else {
      setProvisionError(res.error || 'Errore provisioning');
    }
    setIsProvisioning(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setOfferForm(prev => ({ ...prev, imageUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveOffer = async () => {
    if (!myPharmacy || isOfferSaving) return;
    setIsOfferSaving(true);
    try {
      if (editingOfferId) {
        await updateOffer(editingOfferId, {
           title: offerForm.title,
           description: offerForm.desc,
           isPrivate: offerForm.isPrivate,
           externalLink: offerForm.link,
           imageUrl: offerForm.imageUrl,
           imageFit: offerForm.imageFit,
           imageCropY: offerForm.imageCropY
        });
      } else {
        await addOffer(
          myPharmacy.id, 
          offerForm.title, 
          offerForm.desc, 
          offerForm.isPrivate, 
          offerForm.link, 
          offerForm.imageUrl,
          offerForm.imageFit,
          offerForm.imageCropY
        );
      }
      setShowOfferModal(false);
      await fetchInitialData();
    } catch (err) {
      console.error("Save Offer Error", err);
    } finally {
      setIsOfferSaving(false);
    }
  };

  const exportRefillsPDF = async (mode: 'active' | 'archive' = 'archive') => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');

    const PW = 210, PH = 297, ML = 14, CW = 182, HDRH = 22, BOT = 16;
    const EME: [number,number,number] = [16, 185, 129];
    const DARK: [number,number,number] = [30, 41, 59];
    const MUTE: [number,number,number] = [148, 163, 184];
    const LINE: [number,number,number] = [226, 232, 240];
    const WHT: [number,number,number] = [255, 255, 255];
    const ALTB: [number,number,number] = [248, 250, 252];
    const now = new Date();
    const data = mode === 'active' ? activeRefills : archivedRefills;
    const title = mode === 'active' ? 'ORDINI ATTIVI' : 'ARCHIVIO ORDINI';

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

    const drawHeader = (page: number, total: number) => {
      doc.setFillColor(...EME); doc.rect(0, 0, PW, HDRH - 2, 'F');
      doc.setFillColor(12, 160, 110); doc.rect(0, HDRH - 2, PW, 2, 'F');
      doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...WHT);
      doc.text(title, ML, 11);
      doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(200, 240, 220);
      doc.text('Gestione Ordini & Consegne', ML, 17);
      doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...WHT);
      doc.text('PharmaVia', PW - ML, 11, { align: 'right' });
      doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(200, 240, 220);
      doc.text('Pag. ' + page + ' / ' + total, PW - ML, 17, { align: 'right' });
    };
    const drawFooter = () => {
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2);
      doc.line(ML, PH - 9, PW - ML, PH - 9);
      doc.setFontSize(6); doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE);
      doc.text('PharmaVia  —  Documento riservato ad uso interno della farmacia.', PW / 2, PH - 6, { align: 'center' });
    };

    drawHeader(1, 1);

    // Pharmacy info block
    const sy = HDRH + 4;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.35);
    doc.rect(ML, sy, CW, 22, 'S');
    doc.setFillColor(...EME); doc.rect(ML, sy, 2.5, 22, 'F');
    doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...EME);
    doc.text('FARMACIA', ML + 5, sy + 5);
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...DARK);
    doc.text(myPharmacy?.name || '—', ML + 5, sy + 12);
    doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE);
    const phInfo = [myPharmacy?.address, myPharmacy?.phone].filter(Boolean).join('  ·  ');
    doc.text(phInfo || '—', ML + 5, sy + 18);
    doc.setFontSize(6); doc.setFont('helvetica', 'italic'); doc.setTextColor(...MUTE);
    doc.text('Generato: ' + format(now, 'dd MMMM yyyy HH:mm', { locale: it }), PW - ML, sy + 5, { align: 'right' });
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...DARK);
    doc.text(data.length + ' ordini', PW - ML, sy + 14, { align: 'right' });

    let y = sy + 28;

    // Summary stats (active mode only)
    if (mode === 'active') {
      const pending = data.filter(r => r.status === 'PENDING').length;
      const ready   = data.filter(r => r.status === 'READY').length;
      const deliv   = data.filter(r => r.fulfillmentType === 'DELIVERY').length;
      const stats = [
        { label: 'In attesa', value: pending },
        { label: 'Pronti',    value: ready   },
        { label: 'Consegne', value: deliv    },
      ];
      const sw = (CW - 8) / 3;
      stats.forEach((s, i) => {
        const sx = ML + i * (sw + 4);
        doc.setFillColor(...ALTB); doc.setDrawColor(...LINE); doc.setLineWidth(0.2);
        doc.rect(sx, y, sw, 15, 'FD');
        doc.setFontSize(15); doc.setFont('helvetica', 'bold'); doc.setTextColor(...DARK);
        doc.text(String(s.value), sx + sw / 2, y + 10, { align: 'center' });
        doc.setFontSize(6); doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE);
        doc.text(s.label.toUpperCase(), sx + sw / 2, y + 14, { align: 'center' });
      });
      y += 21;
    }

    // Main orders table
    autoTable(doc, {
      startY: y,
      head: [['Paziente', 'Farmaco / Dosaggio', 'Tipo', 'Data', 'Stato']],
      body: data.map(r => [
        r.patientName,
        r.medicationName + (r.dosage ? '\n' + r.dosage : ''),
        r.fulfillmentType === 'DELIVERY' ? 'Consegna' : 'Ritiro',
        format(r.timestamp, 'dd/MM/yyyy HH:mm'),
        mode === 'active'
          ? (r.status === 'PENDING' ? 'In attesa' : r.status === 'READY' ? 'Pronto' : r.status)
          : (r.status === 'CANCELLED' ? 'Annullato' : r.status === 'DELIVERED' ? 'Consegnato' : 'Ritirato'),
      ]),
      theme: 'striped',
      margin: { top: HDRH + 4, left: ML, right: ML, bottom: BOT },
      headStyles: { fillColor: DARK, textColor: WHT, fontSize: 7, fontStyle: 'bold', cellPadding: 2.5 },
      bodyStyles: { fontSize: 7.5, cellPadding: 2.5, textColor: DARK },
      alternateRowStyles: { fillColor: ALTB },
      columnStyles: {
        0: { cellWidth: 40, fontStyle: 'bold' },
        1: { cellWidth: 58 },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 30 },
        4: { cellWidth: 32, halign: 'center' },
      },
    });

    // Delivery addresses appendix (active mode)
    if (mode === 'active') {
      const deliveries = data.filter(r => r.fulfillmentType === 'DELIVERY' && r.deliveryAddress);
      if (deliveries.length > 0) {
        let iy = ((doc as any).lastAutoTable?.finalY ?? 0) + 10;
        if (iy + deliveries.length * 7 + 10 > PH - BOT) { doc.addPage(); iy = HDRH + 4; }
        doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...DARK);
        doc.text('Indirizzi di consegna', ML, iy);
        doc.setDrawColor(...LINE); doc.setLineWidth(0.2);
        doc.line(ML, iy + 2, PW - ML, iy + 2);
        iy += 7;
        deliveries.forEach(r => {
          doc.setFontSize(7); doc.setFont('helvetica', 'bold'); doc.setTextColor(...DARK);
          doc.text(r.patientName + ':', ML, iy);
          doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE);
          doc.text(r.deliveryAddress || '—', ML + 35, iy);
          iy += 6;
        });
      }
    }

    // Redraw chrome on all pages
    const np = doc.getNumberOfPages();
    for (let p = 1; p <= np; p++) { doc.setPage(p); drawHeader(p, np); drawFooter(); }

    doc.save(mode === 'active'
      ? `ordini_attivi_${format(now, 'yyyyMMdd_HHmm')}.pdf`
      : `archivio_ordini_${format(now, 'yyyyMMdd')}.pdf`);
  };

  const speak = (text: string) => {
    if (!settings.ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'IT' ? 'it-IT' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const handleSaveSettings = async () => {
    if (!myPharmacy || isSettingsSaving) return;
    setIsSettingsSaving(true);
    const { updatePharmacy } = usePharmaviaStore.getState();
    const res = await updatePharmacy(myPharmacy.id, {
      phone: settingsForm.phone,
      website: settingsForm.website,
      openingHours: settingsForm.openingHours
    });
    if (res.success) {
      setShowSettingsModal(false);
      setToast("Informazioni Hub aggiornate con successo", "success");
    } else {
      setToast(res.error || "Errore durante l'aggiornamento", "error");
    }
    setIsSettingsSaving(false);
  };

  const handleSaveIntegration = async () => {
    if (!myPharmacy || isSavingIntegration) return;
    setIsSavingIntegration(true);
    const { updatePharmacy } = usePharmaviaStore.getState();
    const res = await updatePharmacy(myPharmacy.id, {
      webhookUrl: integrationForm.webhookUrl || undefined,
      supportsDelivery: integrationForm.supportsDelivery,
      deliveryRadius: integrationForm.deliveryRadius,
    });
    if (res.success) {
      setToast("Impostazioni integrazione salvate", "success");
    } else {
      setToast(res.error || "Errore durante il salvataggio", "error");
    }
    setIsSavingIntegration(false);
  };

  const handleTestWebhook = async () => {
    if (!integrationForm.webhookUrl || isTestingWebhook) return;
    setIsTestingWebhook(true);
    setWebhookTestResult(null);
    try {
      const response = await fetch(integrationForm.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'TEST', source: 'pharmavia', pharmacyId: myPharmacy?.id, timestamp: Date.now() }),
        signal: AbortSignal.timeout(5000),
      });
      setWebhookTestResult(response.ok ? 'success' : 'error');
    } catch {
      setWebhookTestResult('error');
    }
    setIsTestingWebhook(false);
  };

  return (
    <div
      className={`h-screen flex overflow-hidden font-sans transition-colors duration-300 ${settings.isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      onClick={(e) => {
      if (settings.ttsEnabled) {
        const target = e.target as HTMLElement;
        const text = target.innerText || target.getAttribute('aria-label');
        if (text) speak(text);
      }
    }}>
      <aside className={`hidden md:flex w-72 flex-col p-6 space-y-10 shrink-0 shadow-xl transition-colors duration-300 ${settings.isDarkMode ? 'bg-brand-dark border-r border-emerald-500/10' : 'bg-brand-dark'}`}>
        <div className="flex items-center space-x-3 px-2">
           <img src="/pharmavia-logo.png" alt="PharmaVia" className="h-8 w-auto brightness-110" />
        </div>
        <nav className="flex-1 space-y-1.5">
           <SidebarItem icon={LayoutDashboard} label="Dashboard" active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} isDarkMode={settings.isDarkMode} />
           <SidebarItem 
              icon={UserPlus} 
              label="Licenze & CRM" 
              active={activeTab === 'licenses'} 
              onClick={() => setActiveTab('licenses')} 
              count={pendingRequests.length} 
              countColor="amber"
              isDarkMode={settings.isDarkMode}
           />
           <SidebarItem icon={Package} label="Refill Pendenti" active={activeTab === 'refills'} onClick={() => setActiveTab('refills')} count={activeRefills.length} isDarkMode={settings.isDarkMode} />
           <SidebarItem icon={TrendingUp} label="Marketing Hub" active={activeTab === 'marketing'} onClick={() => setActiveTab('marketing')} isDarkMode={settings.isDarkMode} />
           {currentUser?.role === UserRole.SUPER_ADMIN && (
             <SidebarItem icon={Settings} label="Integrazione" active={activeTab === 'integration'} onClick={() => setActiveTab('integration')} isDarkMode={settings.isDarkMode} />
           )}
        </nav>
        
        <div className="space-y-4">
          <div className="px-4 py-3 bg-white/5 rounded-xl flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-white/40 tracking-widest">Tema</span>
            <ThemeToggle className="scale-75 origin-right" />
          </div>
          <button onClick={logout} className="w-full p-4 bg-white/5 rounded-xl text-white/60 flex items-center justify-center space-x-3 font-bold text-[11px] uppercase hover:bg-rose-500 hover:text-white transition-all"><LogOut size={16} /><span>Log Out</span></button>
        </div>
      </aside>

      <main className={`flex-1 overflow-y-auto no-scrollbar relative transition-colors duration-300 ${settings.isDarkMode ? 'bg-slate-950' : 'bg-slate-50'}`}>

        {/* ── Mobile Header (visible only on mobile) ───────────────────────── */}
        <div className={`md:hidden sticky top-0 z-10 px-4 py-3 flex justify-between items-center border-b shadow-sm ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'}`}>
          <div className="flex flex-col min-w-0">
            <img src="/pharmavia-logo.png" alt="PharmaVia" className={`h-6 w-auto mb-0.5 ${settings.isDarkMode ? 'brightness-110' : ''}`} />
            <p className={`text-[10px] font-bold uppercase truncate max-w-[140px] ${settings.isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>{myPharmacy?.name}</p>
          </div>
          <div className="flex items-center space-x-1.5">
            <NotificationCenter />
            <button onClick={() => fetchInitialData(true)} className={`p-2.5 rounded-xl ${settings.isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-400'}`}>
              <RefreshCcw size={16} />
            </button>
            <button
              onClick={logout}
              className={`p-2.5 rounded-xl flex items-center space-x-1.5 transition-colors ${settings.isDarkMode ? 'bg-slate-800 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400' : 'bg-slate-100 text-slate-400 hover:bg-rose-50 hover:text-rose-500'}`}
              aria-label="Logout"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
        <header className={`hidden md:flex sticky top-0 z-10 border-b px-8 py-6 justify-between items-center shadow-sm transition-colors duration-300 ${settings.isDarkMode ? 'bg-brand-dark/80 backdrop-blur-md border-emerald-500/10' : 'bg-white border-slate-200'}`}>
           <div>
              <h1 className={`text-2xl font-display font-extrabold ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{myPharmacy?.name}</h1>
              <div className="flex items-center space-x-3 mt-1">
                <p className="text-[10px] font-bold uppercase text-emerald-500">Status: Hub Attivo</p>
                <span className="w-1 h-1 rounded-full bg-slate-300" />
                <p className={`text-[10px] font-bold uppercase ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{myPharmacy?.address}</p>
                {myPharmacy?.openingHours && (() => {
                  const todayKey: DayKey = (['dom','lun','mar','mer','gio','ven','sab'] as DayKey[])[new Date().getDay()];
                  const today = parseHoursData(myPharmacy.openingHours)[todayKey];
                  return (
                    <>
                      <span className="w-1 h-1 rounded-full bg-slate-300" />
                      <div className="flex items-center space-x-1">
                        <Clock size={10} className={today?.open ? 'text-emerald-500' : 'text-rose-500'} />
                        <p className={`text-[10px] font-bold uppercase ${today?.open ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {today?.open ? `Oggi: ${today.from}–${today.to}${today.from2 ? ` | ${today.from2}–${today.to2}` : ''}` : 'Oggi: Chiuso'}
                        </p>
                      </div>
                    </>
                  );
                })()}
                <button 
                  onClick={() => {
                    setSettingsForm({
                      phone: myPharmacy?.phone || '',
                      website: myPharmacy?.website || '',
                      openingHours: myPharmacy?.openingHours || ''
                    });
                    setShowSettingsModal(true);
                  }}
                  className="ml-2 p-1.5 hover:bg-emerald-500/10 rounded-lg text-emerald-500 transition-all flex items-center"
                >
                  <Edit2 size={12} />
                  <span className="text-[8px] font-black uppercase ml-1">Modifica Hub</span>
                </button>
              </div>
           </div>
           <div className="flex items-center space-x-3">
             <NotificationCenter />
             <button onClick={() => fetchInitialData(true)} className={`p-3 transition-colors rounded-xl ${settings.isDarkMode ? 'bg-slate-800 text-slate-400 hover:text-emerald-500' : 'bg-slate-50 text-slate-400 hover:text-emerald-500'}`}><RefreshCcw size={20}/></button>
           </div>
        </header>

        <div className="p-4 md:p-8 pb-24 md:pb-8">
           {activeTab === 'overview' && (
             <div className="space-y-6 md:space-y-8 animate-in fade-in">
                {/* Desktop stats row */}
                <div className="hidden md:grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                   <OverviewCard icon={Users} label="Pazienti Hub" value={stats.totalPatients} color="emerald" isDarkMode={settings.isDarkMode} onClick={() => setActiveTab('licenses')} />
                   <OverviewCard icon={Activity} label="Aderenza Hub" value={`${stats.adherence}%`} color="blue" isDarkMode={settings.isDarkMode} />
                   <OverviewCard icon={Package} label="Refill Pendenti" value={stats.pendingRefills} color="amber" isDarkMode={settings.isDarkMode} onClick={() => { setActiveTab('refills'); setRefillSubTab('active'); }} />
                   <OverviewCard icon={BarChart3} label="Refill Totali" value={stats.totalRefills} color="blue" isDarkMode={settings.isDarkMode} onClick={() => { setActiveTab('refills'); setRefillSubTab('archive'); }} />
                   <OverviewCard icon={CreditCard} label="Occupazione Hub" value={`${stats.licenseUsage}/${stats.totalLicenses}`} color="emerald" isDarkMode={settings.isDarkMode} />
                </div>

                {/* Mobile stats 2x2 grid */}
                <div className="grid grid-cols-2 gap-3 md:hidden">
                  {[
                    { icon: Package, label: 'Ordini Attivi', value: stats.pendingRefills, color: 'amber', tab: 'refills' as const },
                    { icon: Users, label: 'Pazienti', value: stats.totalPatients, color: 'emerald', tab: 'licenses' as const },
                    { icon: Activity, label: 'Aderenza', value: `${stats.adherence}%`, color: 'blue', tab: null },
                    { icon: CreditCard, label: 'Hub', value: `${stats.licenseUsage}/${stats.totalLicenses}`, color: 'emerald', tab: null },
                  ].map(({ icon: Icon, label, value, color, tab }) => (
                    <button
                      key={label}
                      onClick={() => tab && setActiveTab(tab)}
                      className={`p-4 rounded-2xl border text-left space-y-2 active:scale-95 transition-all ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-100'} shadow-sm`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${color === 'emerald' ? 'bg-emerald-500/10 text-emerald-500' : color === 'blue' ? 'bg-blue-500/10 text-blue-500' : 'bg-amber-500/10 text-amber-500'}`}>
                        <Icon size={18} />
                      </div>
                      <div>
                        <p className={`text-[9px] font-bold uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>{label}</p>
                        <p className={`text-2xl font-display font-extrabold ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{value}</p>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Quick action for mobile: pending requests badge */}
                {activeRefills.length > 0 && (
                  <button
                    onClick={() => setActiveTab('refills')}
                    className="md:hidden w-full p-4 bg-amber-500 text-white rounded-2xl font-bold text-sm flex items-center justify-between shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center"><Package size={18} /></div>
                      <div className="text-left">
                        <p className="text-[10px] font-black uppercase tracking-wider opacity-80">Richieste in attesa</p>
                        <p className="text-lg font-display font-extrabold">{activeRefills.length} ordini da gestire</p>
                      </div>
                    </div>
                    <span className="text-white/60">›</span>
                  </button>
                )}
             </div>
           )}

           {activeTab === 'licenses' && (
             <div className="space-y-8 animate-in fade-in">
                <div className="flex justify-between items-center">
                   <div>
                      <h2 className="text-2xl font-display font-extrabold text-brand-dark">Licenze & CRM</h2>
                      <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wider mt-0.5">Gestione Centralizzata Pazienti</p>
                   </div>
                   <button 
                     onClick={() => setShowProvisionModal(true)}
                     className="px-6 py-3.5 bg-emerald-600 text-white rounded-xl font-bold text-[13px] uppercase tracking-wider shadow-lg shadow-emerald-600/20 flex items-center space-x-2 hover:bg-emerald-700 active:scale-95 transition-all"
                   >
                     <Plus size={18} strokeWidth={2.5} />
                     <span>Gestisci Licenze</span>
                   </button>
                </div>

                 {pendingRequests.length > 0 && (
                  <div className="bg-brand-warning/5 border border-brand-warning/10 rounded-xl p-6 space-y-4 shadow-sm animate-in slide-in-from-top duration-500">
                    <div className="flex items-center space-x-3">
                       <Bell className="text-brand-warning" size={18} />
                       <h3 className="text-sm font-display font-extrabold text-brand-dark uppercase tracking-tight">Richieste Hub Pendenti ({pendingRequests.length})</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                       {pendingRequests.map(req => (
                         <div key={req.id} className="bg-white p-4 rounded-xl border border-brand-warning/10 flex items-center justify-between shadow-sm">
                            <div className="flex items-center space-x-4">
                               <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-600">
                                  <UserPlus size={18} />
                               </div>
                               <div>
                                  <p className="font-bold text-sm text-brand-dark leading-none">{req.patientName}</p>
                                  <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">{req.patientEmail}</p>
                                  <p className="text-[10px] font-bold text-emerald-600 uppercase mt-0.5">Richiesta Accesso Hub</p>
                               </div>
                            </div>
                            <div className="flex items-center space-x-2">
                               <button onClick={() => rejectHubAccess(req.id)} className="p-2.5 bg-slate-100 text-slate-400 rounded-xl hover:bg-brand-warning hover:text-white transition-all" title="Rifiuta"><X size={16} /></button>
                               <button onClick={() => approveHubAccess(req.id)} className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-lg shadow-emerald-600/10" title="Approva"><Check size={16} strokeWidth={3} /></button>
                            </div>
                         </div>
                       ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                   <div className="lg:col-span-2 space-y-6">
                      <div className="relative group">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-emerald-500 transition-colors" size={18} />
                        <input 
                          placeholder="Cerca per nome o email..." 
                          value={licenseSearch}
                          onChange={e => setLicenseSearch(e.target.value)}
                          className="w-full p-4 pl-12 rounded-xl bg-white border border-slate-200 outline-none focus:border-emerald-500 font-semibold transition-all text-sm shadow-sm" 
                        />
                      </div>

                      {/* Mobile patient cards */}
                      <div className="md:hidden space-y-3">
                        {myPatients.filter(u => u.name.toLowerCase().includes(licenseSearch.toLowerCase()) || u.email.toLowerCase().includes(licenseSearch.toLowerCase())).map(u => {
                          const lic = myActiveLicenses.find(l => l.patientEmail.toLowerCase() === u.email.toLowerCase());
                          const isInvited = u.registrationStatus === 'invited';
                          const isProvisioned = u.registrationStatus === 'provisioned';
                          const isPending = isInvited || isProvisioned;
                          return (
                            <div key={u.id} className={`rounded-2xl border p-4 space-y-3 shadow-sm ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'}`}>
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center space-x-3 min-w-0">
                                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${isInvited ? 'bg-amber-50 text-amber-500' : isProvisioned ? 'bg-orange-50 text-orange-500' : 'bg-emerald-100 text-emerald-600'}`}>{u.name.charAt(0)}</div>
                                  <div className="min-w-0">
                                    <p className={`font-bold text-sm leading-tight truncate ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{u.name}</p>
                                    <p className={`text-[11px] truncate ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>{u.email}</p>
                                    {u.phone && <p className={`text-[10px] mt-0.5 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-300'}`}>{u.phone}</p>}
                                  </div>
                                </div>
                                {isInvited ? (
                                  <span className="shrink-0 flex items-center px-2.5 py-1 bg-amber-50 text-amber-500 rounded-full border border-amber-100 text-[9px] font-black uppercase"><Mail size={9} className="mr-1 animate-pulse" />Invito Inviato</span>
                                ) : isProvisioned ? (
                                  <span className="shrink-0 flex items-center px-2.5 py-1 bg-orange-50 text-orange-500 rounded-full border border-orange-100 text-[9px] font-black uppercase"><Clock size={9} className="mr-1 animate-pulse" />Config. Avvio</span>
                                ) : (
                                  <span className="shrink-0 flex items-center px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-full border border-emerald-100 text-[9px] font-black uppercase"><ShieldCheck size={9} className="mr-1" />Attivo</span>
                                )}
                              </div>
                              <div className="flex gap-2">
                                <button
                                  onClick={() => { setEditingPatientId(u.id); setEditPatientForm({ phone: u.phone || '', loyaltyCardNumber: u.loyaltyCardNumber || '' }); }}
                                  className={`flex-1 py-2.5 rounded-xl font-bold text-[11px] uppercase flex items-center justify-center gap-2 active:scale-95 transition-all border ${settings.isDarkMode ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-50 text-slate-500 border-slate-200'}`}
                                >
                                  <Edit2 size={14} /> Modifica
                                </button>
                                <button
                                  onClick={async () => { if (lic) { const res = await revokeLicense(lic.id); if (!res.success) setToast(res.error || 'Errore', 'error'); } }}
                                  className="flex-1 py-2.5 bg-rose-50 text-rose-500 border border-rose-100 rounded-xl font-bold text-[11px] uppercase flex items-center justify-center gap-2 active:scale-95 transition-all"
                                >
                                  <UserMinus size={14} /> Scollega
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {myPatients.length === 0 && (
                          <div className={`py-16 text-center rounded-2xl ${settings.isDarkMode ? 'bg-slate-900' : 'bg-white border border-slate-200'}`}>
                            <Users size={32} className="mx-auto mb-3 opacity-20" />
                            <p className="font-black uppercase text-[10px] opacity-20">Nessun paziente nel CRM</p>
                          </div>
                        )}
                      </div>

                      {/* Desktop patient table */}
                      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                         <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b border-slate-200">
                               <tr>
                                 <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Paziente</th>
                                 <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-center">Stato</th>
                                 <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-right">Azioni</th>
                               </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                               {myPatients.filter(u => u.name.toLowerCase().includes(licenseSearch.toLowerCase()) || u.email.toLowerCase().includes(licenseSearch.toLowerCase())).map(u => {
                                  const lic = myActiveLicenses.find(l => l.patientEmail.toLowerCase() === u.email.toLowerCase());
                                  const isInvited = u.registrationStatus === 'invited';
                                  const isProvisioned = u.registrationStatus === 'provisioned';
                                  return (
                                    <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
                                       <td className="px-6 py-4">
                                          <div className="flex items-center space-x-3">
                                             <div className={`w-10 h-10 ${isInvited ? 'bg-amber-50 text-amber-500' : isProvisioned ? 'bg-orange-50 text-orange-500' : 'bg-emerald-100 text-emerald-600'} rounded-xl flex items-center justify-center font-bold`}>{u.name.charAt(0)}</div>
                                             <div>
                                               <p className="font-bold text-brand-dark leading-none">{u.name}</p>
                                               <p className="text-[11px] text-slate-400 font-semibold mt-1 tracking-tight">{u.email}</p>
                                               {u.phone && <p className="text-[10px] text-slate-300 font-medium mt-0.5">{u.phone}</p>}
                                             </div>
                                          </div>
                                       </td>
                                       <td className="px-6 py-4 text-center">
                                          <div className="flex flex-col items-center">
                                             {isInvited ? (
                                               <div className="flex items-center space-x-1.5 px-3 py-1 bg-amber-50 text-amber-500 rounded-full border border-amber-100">
                                                  <Mail size={11} className="animate-pulse" />
                                                  <span className="text-[10px] font-bold uppercase tracking-wider">Invito Inviato</span>
                                               </div>
                                             ) : isProvisioned ? (
                                               <div className="flex items-center space-x-1.5 px-3 py-1 bg-orange-50 text-orange-500 rounded-full border border-orange-100">
                                                  <Clock size={11} className="animate-pulse" />
                                                  <span className="text-[10px] font-bold uppercase tracking-wider">Config. Avvio</span>
                                               </div>
                                             ) : (
                                               <div className="flex items-center space-x-1.5 px-3 py-1 bg-emerald-100 text-emerald-600 rounded-full border border-emerald-100">
                                                  <ShieldCheck size={11} />
                                                  <span className="text-[10px] font-bold uppercase tracking-wider">Attivo</span>
                                               </div>
                                             )}
                                          </div>
                                       </td>
                                       <td className="px-6 py-4 text-right">
                                          <div className="flex items-center justify-end space-x-2">
                                             <button
                                               onClick={() => {
                                                 setEditingPatientId(u.id);
                                                 setEditPatientForm({ phone: u.phone || '', loyaltyCardNumber: u.loyaltyCardNumber || '' });
                                               }}
                                               className="px-3 py-2 bg-slate-50 text-slate-400 border border-slate-200 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-50 hover:text-emerald-600 transition-all active:scale-95 shadow-sm"
                                               title="Modifica dettagli paziente"
                                             >
                                               <Edit2 size={14} />
                                             </button>
                                             <button 
                                               onClick={async () => {
                                                 if (lic) {
                                                   const res = await revokeLicense(lic.id);
                                                   if (!res.success) setToast(res.error || 'Errore durante la revoca della licenza', 'error');
                                                 }
                                               }}
                                               className="px-4 py-2 bg-white text-brand-warning border border-slate-200 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-brand-warning hover:text-white transition-all active:scale-95 shadow-sm"
                                             >
                                               Scollega
                                             </button>
                                          </div>
                                       </td>
                                    </tr>
                                  );
                               })}
                               {myPatients.length === 0 && <tr><td colSpan={3} className="py-20 text-center opacity-20 font-black uppercase text-[10px]">Nessun paziente nel CRM</td></tr>}
                            </tbody>
                         </table>
                      </div>
                   </div>

                   <div className="space-y-6">
                      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
                         <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Hub Capacity</h3>
                         <div className="flex items-center justify-between">
                            <span className="text-4xl font-display font-extrabold text-brand-dark">{stats.licenseUsage}</span>
                            <span className="text-slate-200 font-bold text-2xl">/</span>
                            <span className="text-2xl font-display font-extrabold text-slate-400">{stats.totalLicenses}</span>
                         </div>
                         <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full transition-all duration-1000" style={{ width: `${(stats.licenseUsage/stats.totalLicenses)*100}%` }} />
                         </div>
                         <p className="text-[11px] font-semibold text-slate-400 leading-relaxed italic">Le licenze occupate includono sia i pazienti attivi che quelli in fase di attivazione.</p>
                      </div>
                   </div>
                </div>
             </div>
           )}

           {activeTab === 'refills' && (
             <div className="space-y-6 md:space-y-8 animate-in fade-in">
                <div className="flex justify-between items-center">
                   <div>
                      <h2 className={`text-xl md:text-2xl font-display font-extrabold ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Gestione Refill</h2>
                      <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wider mt-0.5">Gestione Ordini e Archivio</p>
                   </div>
                   <div className="flex bg-slate-100 p-1 rounded-xl">
                     <button 
                        onClick={() => setRefillSubTab('active')}
                        className={`px-3 md:px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${refillSubTab === 'active' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                     >
                       Attivi ({activeRefills.length})
                     </button>
                     <button 
                        onClick={() => setRefillSubTab('archive')}
                        className={`px-3 md:px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${refillSubTab === 'archive' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                     >
                       Archivio ({archivedRefills.length})
                     </button>
                   </div>
                </div>

                {refillSubTab === 'active' ? (
                  <div className="space-y-6">
                      <div className="flex flex-col md:flex-row gap-4">
                      <div className="relative flex-1 group">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-emerald-500 transition-colors" size={18} />
                        <input 
                          placeholder="Cerca per paziente o farmaco..." 
                          value={refillSearch}
                          onChange={e => setRefillSearch(e.target.value)}
                          className={`w-full p-4 pl-12 rounded-xl border outline-none focus:border-emerald-500 font-semibold transition-all text-sm shadow-sm ${settings.isDarkMode ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500' : 'bg-white border-slate-200'}`}
                        />
                      </div>
                      <button
                        onClick={() => exportRefillsPDF('active')}
                        disabled={activeRefills.length === 0}
                        className={`px-5 py-4 border rounded-xl font-bold text-[11px] uppercase tracking-wider flex items-center justify-center space-x-2 transition-all disabled:opacity-50 ${settings.isDarkMode ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-emerald-500 hover:text-emerald-400' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                      >
                        <FileText size={16} />
                        <span>Export PDF</span>
                      </button>
                    </div>

                    {/* Mobile card view */}
                    <div className="md:hidden space-y-3">
                      {activeRefills.map(ref => (
                        <MobileRefillCard
                          key={ref.id}
                          refill={ref}
                          isDarkMode={settings.isDarkMode}
                          onCancel={() => updateRefillStatus(ref.id, 'CANCELLED')}
                          onReady={() => updateRefillStatus(ref.id, 'READY')}
                          onPickedUp={() => updateRefillStatus(ref.id, 'PICKED_UP')}
                          onDelivered={() => updateRefillStatus(ref.id, 'DELIVERED')}
                        />
                      ))}
                      {activeRefills.length === 0 && (
                        <div className={`py-16 text-center rounded-2xl ${settings.isDarkMode ? 'bg-slate-900' : 'bg-white border border-slate-200'}`}>
                          <Package size={32} className="mx-auto mb-3 opacity-20" />
                          <p className="font-black uppercase text-[10px] opacity-20">Nessun refill attivo</p>
                        </div>
                      )}
                    </div>

                    {/* Desktop table view */}
                    <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Paziente</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Farmaco</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Data Richiesta</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-center">Stato</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-right">Azioni</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeRefills.map(ref => (
                            <tr key={ref.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="px-6 py-4">
                                <div className="space-y-1">
                                  <p className="font-bold text-brand-dark text-sm">{ref.patientName}</p>
                                  {ref.fulfillmentType === 'DELIVERY' && (
                                    <div className="flex items-center space-x-1">
                                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-600 text-[8px] font-black uppercase flex items-center space-x-1">
                                        <Truck size={9} className="mr-0.5" />CONSEGNA
                                      </span>
                                    </div>
                                  )}
                                  {ref.deliveryAddress && (
                                    <p className="text-[10px] text-slate-400 flex items-center space-x-1"><MapPin size={10} className="shrink-0" /><span>{ref.deliveryAddress}</span></p>
                                  )}
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <div>
                                  <p className="font-semibold text-slate-600 text-sm">{ref.medicationName}</p>
                                  <p className="text-[10px] font-bold text-emerald-600">{ref.dosage}</p>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <p className="text-xs font-bold text-slate-400">{format(ref.timestamp, 'dd/MM/yyyy HH:mm')}</p>
                              </td>
                              <td className="px-6 py-4 text-center">
                                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${ref.status === 'READY' ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-warning/10 text-brand-warning'}`}>
                                  {ref.status === 'READY' ? 'Pronto' : 'Richiesto'}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="flex items-center justify-end space-x-2">
                                  <button onClick={() => updateRefillStatus(ref.id, 'CANCELLED')} className="p-2 bg-slate-50 text-slate-400 rounded-lg hover:text-brand-warning transition-colors" title="Annulla"><X size={16} /></button>
                                  {ref.status === 'PENDING' ? (
                                    <button onClick={() => updateRefillStatus(ref.id, 'READY')} className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-bold text-[10px] uppercase tracking-wider shadow-sm hover:bg-emerald-700 transition-all">Pronto</button>
                                  ) : ref.fulfillmentType === 'DELIVERY' ? (
                                    <button onClick={() => updateRefillStatus(ref.id, 'DELIVERED')} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-[10px] uppercase tracking-wider shadow-sm hover:bg-blue-700 transition-all flex items-center space-x-1"><Truck size={12} /><span>Consegnato</span></button>
                                  ) : (
                                    <button onClick={() => updateRefillStatus(ref.id, 'PICKED_UP')} className="px-4 py-2 bg-brand-secondary text-white rounded-lg font-bold text-[10px] uppercase tracking-wider shadow-sm hover:bg-brand-secondary/90 transition-all">Ritirato</button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                          {activeRefills.length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-20 text-center opacity-20 font-black uppercase text-[10px]">Nessun refill attivo</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="relative flex-1 group">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-emerald-500 transition-colors" size={18} />
                        <input 
                          placeholder="Filtra per paziente o farmaco..." 
                          value={refillSearch}
                          onChange={e => setRefillSearch(e.target.value)}
                          className="w-full p-4 pl-12 rounded-xl bg-white border border-slate-200 outline-none focus:border-emerald-500 font-semibold transition-all text-sm shadow-sm" 
                        />
                      </div>
                      <button 
                        onClick={() => exportRefillsPDF('archive')}
                        disabled={archivedRefills.length === 0}
                        className="px-6 py-4 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-[11px] uppercase tracking-wider flex items-center justify-center space-x-2 hover:bg-slate-50 transition-all disabled:opacity-50"
                      >
                        <FileText size={18} />
                        <span>Esporta PDF</span>
                      </button>
                    </div>

                    {/* Mobile archive cards */}
                    <div className="md:hidden space-y-3">
                      {archivedRefills.map(ref => (
                        <div key={ref.id} className={`rounded-2xl border p-4 space-y-2 shadow-sm ${settings.isDarkMode ? 'bg-slate-900 border-emerald-500/10' : 'bg-white border-slate-200'}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className={`font-bold text-sm ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>{ref.patientName}</p>
                              <p className="text-emerald-600 font-semibold text-sm mt-0.5">{ref.medicationName}</p>
                              {ref.dosage && <p className={`text-xs mt-0.5 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{ref.dosage}</p>}
                              <p className={`text-[10px] font-semibold mt-1.5 ${settings.isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}>{format(ref.timestamp, 'dd/MM/yyyy HH:mm')}</p>
                            </div>
                            <span className={`shrink-0 px-2.5 py-1 rounded-full text-[8px] font-black uppercase ${ref.status === 'CANCELLED' ? 'bg-rose-100 text-rose-500' : ref.status === 'DELIVERED' ? 'bg-blue-100 text-blue-500' : 'bg-slate-100 text-slate-500'}`}>
                              {ref.status === 'CANCELLED' ? 'Annullato' : ref.status === 'DELIVERED' ? 'Consegnato' : 'Ritirato'}
                            </span>
                          </div>
                        </div>
                      ))}
                      {archivedRefills.length === 0 && (
                        <div className={`py-16 text-center rounded-2xl ${settings.isDarkMode ? 'bg-slate-900' : 'bg-white border border-slate-200'}`}>
                          <Package size={32} className="mx-auto mb-3 opacity-20" />
                          <p className="font-black uppercase text-[10px] opacity-20">Nessun refill in archivio</p>
                        </div>
                      )}
                    </div>

                    {/* Desktop archive table */}
                    <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Paziente</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Farmaco</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Dosaggio</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider">Data Ritiro</th>
                            <th className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400 tracking-wider text-right">Stato</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {archivedRefills.map(ref => (
                            <tr key={ref.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="px-6 py-4">
                                <p className="font-bold text-brand-dark text-sm">{ref.patientName}</p>
                              </td>
                              <td className="px-6 py-4">
                                <p className="font-semibold text-slate-600 text-sm">{ref.medicationName}</p>
                              </td>
                              <td className="px-6 py-4">
                                <p className="text-xs font-bold text-emerald-600">{ref.dosage}</p>
                              </td>
                              <td className="px-6 py-4">
                                <p className="text-xs font-bold text-slate-400">{format(ref.timestamp, 'dd/MM/yyyy HH:mm')}</p>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${ref.status === 'CANCELLED' ? 'bg-rose-100 text-rose-500' : ref.status === 'DELIVERED' ? 'bg-blue-100 text-blue-500' : 'bg-slate-100 text-slate-500'}`}>
                                  {ref.status === 'CANCELLED' ? 'Non Ritirato' : ref.status === 'DELIVERED' ? 'Consegnato' : 'Ritirato'}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {archivedRefills.length === 0 && (
                            <tr>
                              <td colSpan={4} className="py-20 text-center opacity-20 font-black uppercase text-[10px]">Nessun refill in archivio</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
             </div>
           )}

           {activeTab === 'marketing' && (
             <div className="space-y-6 md:space-y-8 animate-in fade-in">
                <div className="flex justify-between items-center">
                   <div>
                      <h2 className={`text-xl md:text-2xl font-display font-extrabold ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Marketing & Community</h2>
                      <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wider mt-0.5">Gestione Post ed Offerte</p>
                   </div>
                   <button 
                     onClick={() => { setEditingOfferId(null); setOfferForm({ title: '', desc: '', isPrivate: false, link: '', imageUrl: '', imageFit: 'cover', imageCropY: 50 }); setShowOfferModal(true); }} 
                     className="px-4 md:px-6 py-3 md:py-3.5 bg-emerald-600 text-white rounded-xl font-bold text-[12px] md:text-[13px] uppercase tracking-wider shadow-lg shadow-emerald-600/20 flex items-center space-x-2 hover:bg-emerald-700 active:scale-95 transition-all"
                   >
                     <Plus size={18} strokeWidth={2.5} />
                     <span className="hidden sm:inline">Nuovo Post</span>
                     <span className="sm:hidden">Post</span>
                   </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-8">
                   {offers.filter(o => o.pharmacyId === myPharmacy?.id).map(offer => (
                      <div key={offer.id} className={`rounded-xl border overflow-hidden flex flex-col group transition-all hover:shadow-md ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}>
                         {offer.imageUrl && <div className="h-36 md:h-44 overflow-hidden border-b border-slate-100"><img src={offer.imageUrl} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" referrerPolicy="no-referrer" /></div>}
                         <div className="p-4 md:p-6 space-y-3 md:space-y-4 flex-1 flex flex-col">
                            <div className="flex justify-between items-start">
                               <h4 className={`font-display font-extrabold text-base md:text-lg leading-tight ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>{offer.title}</h4>
                               {offer.isPrivate && <LockIcon size={16} className="text-brand-warning shrink-0 ml-2" />}
                            </div>
                            <p className={`text-sm font-semibold leading-relaxed line-clamp-3 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{offer.description}</p>
                            <div className="pt-2 flex items-center justify-between mt-auto">
                               <p className={`text-[10px] font-semibold ${settings.isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}>{format(offer.timestamp, 'dd/MM/yyyy')}</p>
                               <div className="flex items-center space-x-2">
                                 <button onClick={() => { setEditingOfferId(offer.id); setOfferForm({ title: offer.title, desc: offer.description, isPrivate: offer.isPrivate, link: offer.externalLink || '', imageUrl: offer.imageUrl || '', imageFit: (offer.imageFit || 'cover') as 'cover' | 'contain', imageCropY: offer.imageCropY ?? 50 }); setShowOfferModal(true); }} className={`p-2 rounded-lg transition-colors ${settings.isDarkMode ? 'bg-slate-800 text-slate-400 hover:text-emerald-400' : 'bg-slate-50 text-slate-400 hover:text-emerald-600'}`}><Edit2 size={14}/></button>
                                 <button onClick={() => setConfirmingDeleteOfferId(offer.id)} className={`p-2 rounded-lg transition-colors ${settings.isDarkMode ? 'bg-slate-800 text-slate-400 hover:text-rose-400' : 'bg-slate-50 text-slate-400 hover:text-brand-warning'}`}><Trash2 size={14}/></button>
                               </div>
                            </div>
                         </div>
                      </div>
                   ))}
                   {offers.filter(o => o.pharmacyId === myPharmacy?.id).length === 0 && (
                     <div className={`col-span-full py-16 text-center rounded-2xl ${settings.isDarkMode ? 'bg-slate-900' : 'bg-white border border-slate-200'}`}>
                       <Send size={32} className="mx-auto mb-3 opacity-20" />
                       <p className="font-black uppercase text-[10px] opacity-20">Nessun post pubblicato</p>
                       <button onClick={() => { setEditingOfferId(null); setOfferForm({ title: '', desc: '', isPrivate: false, link: '', imageUrl: '', imageFit: 'cover', imageCropY: 50 }); setShowOfferModal(true); }} className="mt-4 px-6 py-3 bg-emerald-600 text-white rounded-xl font-bold text-[12px] uppercase tracking-wider">Crea il primo post</button>
                     </div>
                   )}
                </div>
             </div>
           )}

           {/* ── Integration & Delivery Tab ──────────────────────────────── */}
           {activeTab === 'integration' && (
             <div className="space-y-8 animate-in fade-in">
               <div className="flex justify-between items-center">
                 <div>
                   <h2 className={`text-xl md:text-2xl font-display font-extrabold ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Integrazione & Consegne</h2>
                   <p className={`text-[11px] font-bold uppercase tracking-wider mt-0.5 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Gestione Gestionale & Servizi Aggiuntivi</p>
                 </div>
               </div>

               {/* Mobile-only: Quick link to Licenze section */}
               <button
                 onClick={() => setActiveTab('licenses')}
                 className={`md:hidden w-full p-4 rounded-2xl border flex items-center justify-between transition-all active:scale-95 ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}
               >
                 <div className="flex items-center space-x-3">
                   <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><Users size={18} /></div>
                   <div className="text-left">
                     <p className={`font-bold text-sm ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Licenze & CRM</p>
                     <p className="text-[10px] font-semibold text-slate-400">{stats.licenseUsage} pazienti attivi · {pendingRequests.length > 0 ? `${pendingRequests.length} richieste pendenti` : 'nessuna richiesta'}</p>
                   </div>
                 </div>
                 <span className="text-slate-400">›</span>
               </button>

               <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                 {/* Delivery Settings */}
                 <div className={`p-6 rounded-2xl border space-y-5 ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}>
                   <div className="flex items-center space-x-3">
                     <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                       <Truck size={20} />
                     </div>
                     <div>
                       <h3 className={`font-display font-extrabold text-base ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Consegna a Domicilio</h3>
                       <p className={`text-[10px] font-bold uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Abilita il servizio di delivery</p>
                     </div>
                   </div>

                   <button
                     onClick={() => setIntegrationForm(f => ({ ...f, supportsDelivery: !f.supportsDelivery }))}
                     className={`w-full p-4 rounded-xl border-2 flex items-center justify-between transition-all ${integrationForm.supportsDelivery ? 'bg-amber-500/5 border-amber-500/20 text-amber-600' : (settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-400')}`}
                   >
                     <div className="flex items-center space-x-3">
                       <Truck size={18} />
                       <span className="text-[12px] font-bold uppercase tracking-wider">
                         {integrationForm.supportsDelivery ? 'Consegna Abilitata' : 'Consegna Disabilitata'}
                       </span>
                     </div>
                     <div className={`w-11 h-6 rounded-full p-1 transition-colors ${integrationForm.supportsDelivery ? 'bg-amber-500' : 'bg-slate-300'}`}>
                       <div className={`w-4 h-4 rounded-full bg-white shadow transition-all ${integrationForm.supportsDelivery ? 'translate-x-5' : ''}`} />
                     </div>
                   </button>

                   {integrationForm.supportsDelivery && (
                     <div className="space-y-2 animate-in fade-in">
                       <label className={`text-[10px] font-bold uppercase tracking-wider ml-1 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Raggio di Consegna (km)</label>
                       <div className="flex items-center space-x-3">
                         <input
                           type="range" min={1} max={30} step={1}
                           value={integrationForm.deliveryRadius}
                           onChange={e => setIntegrationForm(f => ({ ...f, deliveryRadius: Number(e.target.value) }))}
                           className="flex-1 accent-amber-500"
                         />
                         <span className={`w-16 text-center font-display font-extrabold text-lg ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>
                           {integrationForm.deliveryRadius} km
                         </span>
                       </div>
                       <div className={`p-3 rounded-xl flex items-start space-x-2 ${settings.isDarkMode ? 'bg-amber-500/5 border border-amber-500/10' : 'bg-amber-50 border border-amber-100'}`}>
                         <MapPin size={14} className="text-amber-500 mt-0.5 shrink-0" />
                         <p className="text-[10px] font-semibold text-amber-600 leading-relaxed">
                           I pazienti entro <strong>{integrationForm.deliveryRadius} km</strong> da {myPharmacy?.address} potranno scegliere la consegna a domicilio quando richiedono un refill. Puoi impostare prezzi e note nelle preferenze paziente.
                         </p>
                       </div>
                     </div>
                   )}
                 </div>

                 {/* Webhook / Gestionale Integration */}
                 <div className={`p-6 rounded-2xl border space-y-5 ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}>
                   <div className="flex items-center space-x-3">
                     <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                       <Zap size={20} />
                     </div>
                     <div>
                       <h3 className={`font-display font-extrabold text-base ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Sincronizzazione Gestionale</h3>
                       <p className={`text-[10px] font-bold uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Webhook per aggiornamento scorte</p>
                     </div>
                   </div>

                   <div className={`p-3 rounded-xl flex items-start space-x-2 ${settings.isDarkMode ? 'bg-slate-800/50' : 'bg-slate-50'}`}>
                     <Link2 size={14} className="text-emerald-500 mt-0.5 shrink-0" />
                     <p className={`text-[10px] font-semibold leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                       Inserisci l'URL webhook del tuo gestionale (Wingesfar, FarmaClick, Kroll, ecc.). Quando un farmaco viene ritirato o consegnato, PharmaVia notificherà automaticamente il tuo sistema per aggiornare le scorte in tempo reale.
                     </p>
                   </div>

                   <div className="space-y-2">
                     <label className={`text-[10px] font-bold uppercase tracking-wider ml-1 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>URL Webhook Gestionale</label>
                     <input
                       type="url"
                       placeholder="https://gestionale.mia-farmacia.it/webhook/pharmavia"
                       value={integrationForm.webhookUrl}
                       onChange={e => { setIntegrationForm(f => ({ ...f, webhookUrl: e.target.value })); setWebhookTestResult(null); }}
                       className={`w-full p-3.5 rounded-xl font-semibold text-sm outline-none transition-all ${settings.isDarkMode ? 'bg-slate-800 border border-slate-700 text-white placeholder-slate-600 focus:border-emerald-500' : 'bg-slate-50 border border-slate-200 focus:border-emerald-500'}`}
                     />
                   </div>

                   {integrationForm.webhookUrl && (
                     <div className="flex items-center space-x-3 animate-in fade-in">
                       <button
                         onClick={handleTestWebhook}
                         disabled={isTestingWebhook}
                         className={`flex-1 py-3 rounded-xl font-bold text-[11px] uppercase tracking-wider flex items-center justify-center space-x-2 transition-all ${settings.isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                       >
                         {isTestingWebhook ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                         <span>Test Webhook</span>
                       </button>
                       {webhookTestResult && (
                         <div className={`px-3 py-3 rounded-xl flex items-center space-x-2 text-[11px] font-bold ${webhookTestResult === 'success' ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-500'}`}>
                           {webhookTestResult === 'success' ? <Check size={14} /> : <X size={14} />}
                           <span>{webhookTestResult === 'success' ? 'OK' : 'Errore'}</span>
                         </div>
                       )}
                     </div>
                   )}

                   <div className={`p-3 rounded-xl border ${settings.isDarkMode ? 'bg-slate-800/30 border-slate-700' : 'bg-slate-50 border-slate-100'}`}>
                     <p className={`text-[9px] font-bold uppercase tracking-wider mb-2 ${settings.isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Payload inviato al webhook</p>
                     <pre className={`text-[10px] font-mono leading-relaxed ${settings.isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>{`{\n  "event": "PICKED_UP" | "DELIVERED",\n  "medicationName": "Tachipirina 500mg",\n  "dosage": "1 compressa",\n  "patientName": "Mario Rossi",\n  "fulfillmentType": "PICKUP" | "DELIVERY",\n  "pharmacyId": "...",\n  "timestamp": 1720000000000\n}`}</pre>
                   </div>
                 </div>

                 {/* Providers Info */}
                 <div className={`lg:col-span-2 p-6 rounded-2xl border space-y-4 ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}>
                   <h3 className={`font-display font-extrabold text-base ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Gestiti Supportati</h3>
                   <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                     {[
                       { name: 'Wingesfar', desc: 'Via webhook REST' },
                       { name: 'FarmaClick', desc: 'Via webhook REST' },
                       { name: 'Kroll Pharmacy', desc: 'Via webhook REST' },
                       { name: 'Custom API', desc: 'Qualsiasi endpoint' },
                     ].map(p => (
                       <div key={p.name} className={`p-4 rounded-xl border text-center ${settings.isDarkMode ? 'border-emerald-500/10 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
                         <p className={`font-bold text-sm ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>{p.name}</p>
                         <p className={`text-[10px] font-semibold mt-1 ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>{p.desc}</p>
                       </div>
                     ))}
                   </div>
                 </div>

                 {/* QR Code — install the app */}
                 <div className={`lg:col-span-2 p-6 rounded-2xl border space-y-5 ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}>
                   <div className="flex items-center space-x-3">
                     <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><Smartphone size={20} /></div>
                     <div>
                       <h3 className={`font-display font-extrabold text-base ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Installa l'App sui Dispositivi</h3>
                       <p className={`text-[10px] font-bold uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>QR Code per pazienti e farmacisti</p>
                     </div>
                   </div>
                   <div className="flex flex-col md:flex-row gap-6 items-start">
                     <div className="flex flex-col items-center space-y-3 shrink-0">
                       <div className={`p-3 rounded-2xl ${settings.isDarkMode ? 'bg-white' : 'bg-white border border-slate-200'}`}>
                         <img
                           src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(typeof window !== 'undefined' ? window.location.origin : 'https://pharmavia.vercel.app')}&color=10b981&bgcolor=ffffff&margin=0`}
                           alt="QR Code installa PharmaVia"
                           className="w-[160px] h-[160px] rounded-lg"
                           loading="lazy"
                         />
                       </div>
                       <button
                         onClick={() => { navigator.clipboard?.writeText(window.location.origin); setToast('Link copiato negli appunti!', 'success'); }}
                         className={`text-[10px] font-bold uppercase px-4 py-2 rounded-xl flex items-center space-x-2 transition-all active:scale-95 ${settings.isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                       >
                         <Copy size={12} /><span>Copia Link</span>
                       </button>
                     </div>
                     <div className="flex-1 space-y-3">
                       <div className={`p-4 rounded-xl space-y-1 ${settings.isDarkMode ? 'bg-slate-800/50' : 'bg-slate-50'}`}>
                         <p className={`text-[11px] font-bold ${settings.isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>📱 iPhone (iOS 16.4+)</p>
                         <p className={`text-[10px] font-semibold leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>Apri il link in <strong>Safari</strong> → tocca il pulsante <strong>Condividi</strong> → <strong>Aggiungi a schermata Home</strong>. Le notifiche push funzionano solo una volta installata.</p>
                       </div>
                       <div className={`p-4 rounded-xl space-y-1 ${settings.isDarkMode ? 'bg-slate-800/50' : 'bg-slate-50'}`}>
                         <p className={`text-[11px] font-bold ${settings.isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>🤖 Android (Chrome)</p>
                         <p className={`text-[10px] font-semibold leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>Apri il link in <strong>Chrome</strong> → tocca <strong>⋮</strong> → <strong>Installa App</strong> oppure <strong>Aggiungi a schermata Home</strong>. I pazienti riceveranno notifiche anche con il telefono bloccato.</p>
                       </div>
                       <div className={`p-3 rounded-xl border ${settings.isDarkMode ? 'bg-emerald-500/5 border-emerald-500/10' : 'bg-emerald-50 border-emerald-100'}`}>
                         <p className="text-[10px] font-semibold leading-relaxed text-emerald-600">💡 Stampa il QR code e posizionalo alla cassa: ogni paziente può installare PharmaVia con una semplice scansione e iniziare a ricevere notifiche sul proprio smartphone.</p>
                       </div>
                     </div>
                   </div>
                 </div>

                 {/* Enable push notifications for this device */}
                 <div className={`lg:col-span-2 p-6 rounded-2xl border space-y-4 ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'} shadow-sm`}>
                   <div className="flex items-center justify-between">
                     <div className="flex items-center space-x-3">
                       <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center"><BellRing size={20} /></div>
                       <div>
                         <h3 className={`font-display font-extrabold text-base ${settings.isDarkMode ? 'text-white' : 'text-brand-dark'}`}>Notifiche Push su questo Dispositivo</h3>
                         <p className={`text-[10px] font-bold uppercase tracking-wider ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Rimani aggiornato sulle richieste in tempo reale</p>
                       </div>
                     </div>
                     <button
                       onClick={async () => {
                         if (!('Notification' in window)) {
                           setToast('Il tuo browser non supporta le notifiche.', 'error');
                           return;
                         }
                         const { subscribeToPush } = usePharmaviaStore.getState();
                         const result = await subscribeToPush();
                         if (result.saved) {
                           setToast('Notifiche abilitate su questo dispositivo!', 'success');
                         } else if (Notification.permission === 'denied') {
                           setToast('Notifiche bloccate. Abilitale nelle impostazioni del browser.', 'error');
                         } else if (result.reason && !result.reason.startsWith('not_')) {
                           setToast(`Errore: ${result.reason}`, 'error');
                         }
                       }}
                       className={`px-5 py-3 rounded-xl font-bold text-[11px] uppercase tracking-wider shadow-lg flex items-center space-x-2 hover:opacity-90 active:scale-95 transition-all ${
                         typeof Notification !== 'undefined' && Notification.permission === 'granted'
                           ? 'bg-emerald-600 text-white shadow-emerald-600/20'
                           : 'bg-blue-600 text-white shadow-blue-600/20'
                       }`}
                     >
                       <BellRing size={14} />
                       <span>{typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'Attive ✓' : 'Abilita'}</span>
                     </button>
                   </div>
                   <div className={`p-3 rounded-xl ${settings.isDarkMode ? 'bg-slate-800/30' : 'bg-slate-50'}`}>
                     <p className={`text-[10px] font-semibold leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                       Richiede la configurazione delle <strong>VAPID keys</strong> su Supabase e la variabile <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-700">VITE_VAPID_PUBLIC_KEY</code> su Vercel. Vedi <code>database/06_PUSH_NOTIFICATIONS.sql</code> per le istruzioni.
                     </p>
                   </div>
                 </div>

               </div>

               <button
                 onClick={handleSaveIntegration}
                 disabled={isSavingIntegration}
                 className="w-full md:w-auto px-8 py-4 bg-emerald-600 text-white rounded-xl font-bold text-[13px] uppercase tracking-wider shadow-lg shadow-emerald-600/20 flex items-center justify-center space-x-2 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 transition-all"
               >
                 {isSavingIntegration ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                 <span>Salva Impostazioni Integrazione</span>
               </button>
             </div>
           )}
        </div>

        {/* ── Mobile Bottom Nav ───────────────────────────────────────────── */}
        <div className={`fixed bottom-0 left-0 right-0 z-20 md:hidden border-t shadow-2xl ${settings.isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-200'}`}>
          <div className="flex" style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)' }}>
            {([
              { icon: LayoutDashboard, label: 'Dashboard', tab: 'overview' as const, count: 0 },
              { icon: Package, label: 'Ordini', tab: 'refills' as const, count: activeRefills.length },
              { icon: Send, label: 'Bacheca', tab: 'marketing' as const, count: 0 },
              ...(currentUser?.role === UserRole.SUPER_ADMIN
                ? [{ icon: Settings, label: 'Hub', tab: 'integration' as const, count: pendingRequests.length }]
                : [{ icon: UserPlus, label: 'Licenze', tab: 'licenses' as const, count: pendingRequests.length }]
              ),
            ] as const).map(({ icon: Icon, label, tab, count }) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-3 flex flex-col items-center justify-center space-y-1 transition-all relative ${activeTab === tab ? 'text-emerald-500' : (settings.isDarkMode ? 'text-slate-500' : 'text-slate-400')}`}
              >
                {count > 0 && (
                  <span className="absolute top-2 left-1/2 translate-x-2 w-4 h-4 bg-amber-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center">{count > 9 ? '9+' : count}</span>
                )}
                <Icon size={22} strokeWidth={activeTab === tab ? 2.5 : 1.8} />
                <span className="text-[9px] font-bold uppercase tracking-wider">{label}</span>
              </button>
            ))}
          </div>
        </div>

      </main>

      {/* Edit Hub Patient Modal */}
      {editingPatientId && (() => {
        const patient = registeredUsers.find(u => u.id === editingPatientId);
        if (!patient) return null;
        return (
          <div className="fixed inset-0 z-[100] bg-brand-dark/80 flex items-center justify-center p-6 backdrop-blur-md">
            <div className="w-full max-w-md bg-white rounded-2xl p-8 border border-slate-200 space-y-6 shadow-2xl animate-in zoom-in duration-300">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xl font-display font-extrabold text-brand-dark tracking-tight">Modifica Paziente</h3>
                  <p className="text-[11px] font-bold text-emerald-600 uppercase mt-0.5 tracking-wider">Dati Clinici Hub</p>
                </div>
                <button onClick={() => setEditingPatientId(null)} className="p-2 bg-slate-50 text-slate-400 rounded-full hover:bg-slate-100 transition-colors"><X size={20} /></button>
              </div>

              <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center font-black">{patient.name.charAt(0)}</div>
                <div>
                  <p className="font-bold text-brand-dark text-sm">{patient.name}</p>
                  <p className="text-[11px] text-slate-400">{patient.email}</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Telefono</label>
                  <input
                    type="tel"
                    placeholder="+39 xxx xxx xxxx"
                    value={editPatientForm.phone}
                    onChange={e => setEditPatientForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full p-3.5 rounded-xl border border-slate-200 outline-none focus:border-emerald-500 font-semibold transition-all text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">N. Tessera Fedeltà</label>
                  <input
                    type="text"
                    placeholder="Numero tessera"
                    value={editPatientForm.loyaltyCardNumber}
                    onChange={e => setEditPatientForm(f => ({ ...f, loyaltyCardNumber: e.target.value }))}
                    className="w-full p-3.5 rounded-xl border border-slate-200 outline-none focus:border-emerald-500 font-semibold transition-all text-sm"
                  />
                </div>
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  onClick={() => setEditingPatientId(null)}
                  className="flex-1 py-3 bg-slate-100 text-slate-500 rounded-xl font-bold text-[11px] uppercase tracking-wider hover:bg-slate-200 transition-all"
                >
                  Annulla
                </button>
                <button
                  onClick={async () => {
                    setIsSavingPatient(true);
                    const res = await updateHubPatient(editingPatientId, editPatientForm);
                    setIsSavingPatient(false);
                    if (res.success) {
                      setEditingPatientId(null);
                      setToast('Dati paziente aggiornati', 'success');
                    } else {
                      setToast(res.error || 'Errore aggiornamento', 'error');
                    }
                  }}
                  disabled={isSavingPatient}
                  className="flex-1 py-3 bg-emerald-600 text-white rounded-xl font-bold text-[11px] uppercase tracking-wider hover:bg-emerald-700 transition-all disabled:opacity-50 flex items-center justify-center space-x-2"
                >
                  {isSavingPatient ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  <span>Salva</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Provisioning/Linking Modal */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-[100] bg-brand-dark/80 flex items-center justify-center p-8 backdrop-blur-md">
           <div className="w-full max-w-lg bg-white rounded-xl p-8 border border-slate-200 space-y-8 shadow-2xl animate-in zoom-in duration-300">
              <div className="flex justify-between items-start">
                 <div>
                    <h3 className="text-2xl font-display font-extrabold text-brand-dark tracking-tight">Attivazione Hub</h3>
                    <p className="text-[11px] font-bold text-emerald-600 uppercase mt-0.5 tracking-wider">Collega o Crea Paziente</p>
                 </div>
                 <button onClick={() => setShowProvisionModal(false)} className="p-2 bg-slate-50 text-slate-400 rounded-full hover:bg-slate-100 transition-colors"><X size={24} /></button>
              </div>

              <div className="p-4 bg-emerald-50 rounded-xl flex items-start space-x-3 border border-emerald-100">
                 <UserCheck className="text-emerald-600 shrink-0" size={18} />
                 <p className="text-[11px] font-semibold text-emerald-600 leading-relaxed italic">
                    Inserisci l'email del paziente. Se è già su PharmaVia, verrà collegato istantaneamente. Se è nuovo, riceverà automaticamente una <strong>email di invito brandizzata</strong> per creare la propria password e attivare l'account.
                 </p>
              </div>

              <form onSubmit={handleProvisioning} className="space-y-5">
                 {provisionError && <div className="p-4 bg-brand-warning/10 text-brand-warning rounded-xl text-[11px] font-bold uppercase tracking-wider text-center border border-brand-warning/20">{provisionError}</div>}
                 
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Email Identificativa *</label>
                    <div className="relative">
                       <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                       <input type="email" placeholder="Email del paziente" required value={provisionForm.email} onChange={e => setProvisionForm({...provisionForm, email: e.target.value})} className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                       <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Nome Completo</label>
                       <input placeholder="Esempio: Mario Rossi" value={provisionForm.name} onChange={e => setProvisionForm({...provisionForm, name: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Codice Fiscale</label>
                       <input placeholder="RSSMRA..." value={provisionForm.taxCode} onChange={e => setProvisionForm({...provisionForm, taxCode: e.target.value.toUpperCase()})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Numero di Telefono</label>
                    <div className="relative">
                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                        <input placeholder="+39..." value={provisionForm.phone} onChange={e => setProvisionForm({...provisionForm, phone: e.target.value})} className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Numero Carta Fedeltà (Members Card)</label>
                    <div className="relative">
                        <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                        <input placeholder="PV-LOYAL-XXXXXX" value={provisionForm.loyaltyCardNumber} onChange={e => setProvisionForm({...provisionForm, loyaltyCardNumber: e.target.value})} className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                 </div>

                 <button type="submit" disabled={isProvisioning} className="w-full py-5 bg-emerald-600 text-white rounded-xl font-bold text-lg shadow-lg shadow-emerald-600/20 flex items-center justify-center space-x-3 active:scale-95 disabled:opacity-30 transition-all">
                    {isProvisioning ? <Loader2 className="animate-spin" /> : <span>Attiva Licenza Hub</span>}
                 </button>
              </form>
           </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] bg-brand-dark/80 flex items-center justify-center p-8 backdrop-blur-md">
           <div className="w-full max-w-md bg-white rounded-xl p-8 border border-slate-200 space-y-8 shadow-2xl animate-in zoom-in duration-300">
              <div className="flex justify-between items-start">
                 <div>
                    <h3 className="text-2xl font-display font-extrabold text-brand-dark tracking-tight">Parametri Hub</h3>
                    <p className="text-[11px] font-bold text-emerald-600 uppercase mt-0.5 tracking-wider">Gestione Contatti Hub</p>
                 </div>
                 <button onClick={() => setShowSettingsModal(false)} className="p-2 bg-slate-50 text-slate-400 rounded-full hover:bg-slate-100 transition-colors"><X size={24} /></button>
              </div>

              <div className="space-y-5">
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Telefono Hub</label>
                    <div className="relative">
                       <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                       <input value={settingsForm.phone} onChange={e => setSettingsForm({...settingsForm, phone: e.target.value})} className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Sito Web Hub</label>
                    <div className="relative">
                       <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                       <input value={settingsForm.website} onChange={e => setSettingsForm({...settingsForm, website: e.target.value})} className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Orari di Apertura</label>
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                       <HoursEditor value={settingsForm.openingHours} onChange={v => setSettingsForm({...settingsForm, openingHours: v})} />
                    </div>
                 </div>
                 
                 <button 
                  disabled={isSettingsSaving}
                  onClick={handleSaveSettings}
                  className="w-full py-5 bg-emerald-600 text-white rounded-xl font-bold text-lg shadow-lg shadow-emerald-600/20 active:scale-95 disabled:opacity-30 flex items-center justify-center space-x-3 transition-all"
                 >
                   {isSettingsSaving ? <Loader2 size={24} className="animate-spin" /> : <span>Salva Modifiche</span>}
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Marketing Modal */}
      {showOfferModal && (
        <div className="fixed inset-0 z-[100] bg-brand-dark/80 flex items-center justify-center p-8 backdrop-blur-md">
           <div className="w-full max-w-lg bg-white rounded-xl p-8 border border-slate-200 space-y-8 shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar">
              <div className="flex justify-between items-center">
                 <h3 className="text-2xl font-display font-extrabold text-brand-dark tracking-tight">{editingOfferId ? 'Modifica Post' : 'Nuova Offerta Community'}</h3>
                 <button onClick={() => setShowOfferModal(false)} className="p-2 bg-slate-50 text-slate-400 rounded-full hover:bg-slate-100 transition-colors"><X size={24} /></button>
              </div>
              <div className="space-y-5">
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Titolo Offerta</label>
                    <input value={offerForm.title} onChange={e => setOfferForm({...offerForm, title: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Descrizione</label>
                    <textarea value={offerForm.desc} onChange={e => setOfferForm({...offerForm, desc: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all min-h-[120px] resize-none" />
                 </div>

                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Foto Allegata</label>
                    <div className="flex flex-col space-y-4">
                        {offerForm.imageUrl ? (
                           <div className="relative w-full h-44 rounded-xl overflow-hidden border-2 border-emerald-500">
                              <img src={offerForm.imageUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              <button onClick={() => setOfferForm({...offerForm, imageUrl: ''})} className="absolute top-2 right-2 p-2 bg-black/60 text-white rounded-full hover:bg-black/80 transition-all"><X size={16}/></button>
                           </div>
                        ) : (
                           <button onClick={() => fileInputRef.current?.click()} className="w-full p-8 border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center space-y-2 text-slate-400 hover:border-emerald-500 hover:text-emerald-500 transition-all">
                              <Camera size={32} />
                              <span className="font-bold text-[11px] uppercase tracking-wider">Carica Immagine</span>
                           </button>
                        )}
                        <input type="file" ref={fileInputRef} onChange={handleImageUpload} className="hidden" accept="image/*" />
                        <div className="relative">
                           <Globe size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
                           <input placeholder="Oppure incolla URL immagine..." value={offerForm.imageUrl} onChange={e => setOfferForm({...offerForm, imageUrl: e.target.value})} className="w-full p-3.5 pl-12 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold outline-none focus:border-emerald-500 transition-all" />
                        </div>
                        {offerForm.imageUrl && (
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Visualizzazione Immagine</label>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setOfferForm(prev => ({ ...prev, imageFit: 'cover' }))}
                                className={`flex-1 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border ${offerForm.imageFit === 'cover' ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm' : 'bg-slate-50 text-slate-400 border-slate-200'}`}
                              >
                                Ritaglia (Cover)
                              </button>
                              <button
                                type="button"
                                onClick={() => setOfferForm(prev => ({ ...prev, imageFit: 'contain' }))}
                                className={`flex-1 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border ${offerForm.imageFit === 'contain' ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm' : 'bg-slate-50 text-slate-400 border-slate-200'}`}
                              >
                                Intera (Contain)
                              </button>
                            </div>
                            {offerForm.imageFit === 'cover' && (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Posizione Ritaglio</label>
                                  <span className="text-[10px] font-bold text-emerald-600">{offerForm.imageCropY === 0 ? 'Alto' : offerForm.imageCropY === 100 ? 'Basso' : offerForm.imageCropY === 50 ? 'Centro' : `${offerForm.imageCropY}%`}</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={5}
                                  value={offerForm.imageCropY}
                                  onChange={e => setOfferForm(prev => ({ ...prev, imageCropY: Number(e.target.value) }))}
                                  className="w-full accent-emerald-500"
                                />
                                <div className="flex justify-between text-[9px] font-bold text-slate-300 uppercase">
                                  <span>Alto</span><span>Centro</span><span>Basso</span>
                                </div>
                                {/* Live preview */}
                                <div className="h-28 w-full rounded-xl overflow-hidden border border-slate-200">
                                  <img src={offerForm.imageUrl} className="w-full h-full object-cover" style={{ objectPosition: `center ${offerForm.imageCropY}%` }} referrerPolicy="no-referrer" />
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                    </div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider ml-1">Link Esterno</label>
                    <input value={offerForm.link} onChange={e => setOfferForm({...offerForm, link: e.target.value})} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none focus:border-emerald-500 transition-all" />
                 </div>
                 
                 <button onClick={() => setOfferForm({...offerForm, isPrivate: !offerForm.isPrivate})} className={`w-full p-4 rounded-xl border-2 flex items-center justify-between transition-all ${offerForm.isPrivate ? 'bg-brand-warning/5 border-brand-warning/20 text-brand-warning' : 'bg-slate-50 border-slate-100 text-slate-400'}`}>
                    <div className="flex items-center space-x-3"><Star size={20} fill={offerForm.isPrivate ? 'currentColor' : 'none'} /><span className="text-[11px] font-bold uppercase tracking-wider">Visibile solo ai pazienti della mia Farmacia</span></div>
                    <div className={`w-10 h-5 rounded-full p-1 transition-colors ${offerForm.isPrivate ? 'bg-brand-warning' : 'bg-slate-300'}`}><div className={`w-3 h-3 rounded-full bg-white transition-all ${offerForm.isPrivate ? 'translate-x-5' : ''}`} /></div>
                 </button>

                 <button 
                  disabled={isOfferSaving}
                  onClick={handleSaveOffer}
                  className="w-full py-5 bg-emerald-600 text-white rounded-xl font-bold text-lg shadow-lg shadow-emerald-600/20 active:scale-95 disabled:opacity-30 flex items-center justify-center space-x-3 transition-all"
                 >
                   {isOfferSaving ? <Loader2 size={24} className="animate-spin" /> : <span>{editingOfferId ? 'Salva Modifiche' : 'Pubblica Community Post'}</span>}
                 </button>
              </div>
           </div>
        </div>
      )}

      {confirmingDeleteOfferId && (
        <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className={`w-full max-w-sm rounded-2xl border p-8 space-y-6 animate-in zoom-in duration-200 ${settings.isDarkMode ? 'bg-slate-900 border-emerald-500/20' : 'bg-white border-slate-200'} shadow-2xl`}>
            <div className="text-center space-y-3">
              <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center mx-auto">
                <Trash2 size={28} className="text-red-500" />
              </div>
              <h3 className={`text-xl font-black ${settings.isDarkMode ? 'text-white' : 'text-slate-900'}`}>Elimina Post</h3>
              <p className={`text-[12px] font-semibold leading-relaxed ${settings.isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Sei sicuro di voler eliminare questo post? L&apos;azione non può essere annullata.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmingDeleteOfferId(null)}
                className={`flex-1 py-3.5 rounded-xl font-bold text-[12px] uppercase tracking-wider border transition-all ${settings.isDarkMode ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-500'}`}
              >
                Annulla
              </button>
              <button
                onClick={async () => { await deleteOffer(confirmingDeleteOfferId); setConfirmingDeleteOfferId(null); }}
                className="flex-1 py-3.5 bg-red-500 text-white rounded-xl font-bold text-[12px] uppercase tracking-wider shadow-md active:scale-95 transition-all"
              >
                Elimina
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Mobile Refill Card ────────────────────────────────────────────────────────
interface MobileRefillCardProps {
  refill: import('../types').RefillRequest;
  isDarkMode: boolean;
  onReady: () => void;
  onPickedUp: () => void;
  onDelivered: () => void;
  onCancel: () => void;
}
const MobileRefillCard: React.FC<MobileRefillCardProps> = ({ refill, isDarkMode, onReady, onPickedUp, onDelivered, onCancel }) => (
  <div className={`rounded-2xl border p-4 space-y-3.5 shadow-sm ${isDarkMode ? 'bg-slate-900 border-emerald-500/10' : 'bg-white border-slate-200'}`}>
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex items-center flex-wrap gap-2">
          <p className={`font-bold text-[15px] leading-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{refill.patientName}</p>
          {refill.fulfillmentType === 'DELIVERY' && (
            <span className="px-2 py-0.5 bg-amber-100 text-amber-600 rounded-full text-[8px] font-black uppercase flex items-center gap-1">
              <Truck size={9} />CONSEGNA
            </span>
          )}
        </div>
        <p className="font-semibold text-emerald-600 text-sm">{refill.medicationName}</p>
        {refill.dosage && <p className={`text-xs font-semibold ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{refill.dosage}</p>}
        {refill.deliveryAddress && (
          <p className={`text-[11px] flex items-center gap-1 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
            <MapPin size={11} className="shrink-0" />{refill.deliveryAddress}
          </p>
        )}
        <p className={`text-[10px] font-semibold ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}>{format(refill.timestamp, 'dd/MM HH:mm')}</p>
      </div>
      <span className={`shrink-0 px-2.5 py-1 rounded-full text-[8px] font-black uppercase tracking-wider ${refill.status === 'READY' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
        {refill.status === 'READY' ? 'Pronto' : 'In Attesa'}
      </span>
    </div>
    <div className="flex gap-2 pt-1">
      <button
        onClick={onCancel}
        className={`p-3.5 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-400 hover:text-rose-400' : 'bg-slate-100 text-slate-400 hover:text-rose-500'}`}
      >
        <X size={18} />
      </button>
      {refill.status === 'PENDING' ? (
        <button onClick={onReady} className="flex-1 py-3.5 bg-emerald-600 text-white rounded-xl font-bold text-[13px] uppercase tracking-wider shadow-sm active:scale-95 transition-all">
          Segna Pronto
        </button>
      ) : refill.fulfillmentType === 'DELIVERY' ? (
        <button onClick={onDelivered} className="flex-1 py-3.5 bg-blue-600 text-white rounded-xl font-bold text-[13px] uppercase tracking-wider shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2">
          <Truck size={16} /><span>Consegnato</span>
        </button>
      ) : (
        <button onClick={onPickedUp} className="flex-1 py-3.5 bg-brand-secondary text-white rounded-xl font-bold text-[13px] uppercase tracking-wider shadow-sm active:scale-95 transition-all">
          Ritirato ✓
        </button>
      )}
    </div>
  </div>
);
// ─────────────────────────────────────────────────────────────────────────────

const SidebarItem = ({ icon: Icon, label, active, onClick, count, countColor = 'emerald', isDarkMode }: any) => (
  <button onClick={onClick} className={`w-full p-3.5 rounded-xl flex items-center justify-between transition-all group ${active ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : (isDarkMode ? 'text-slate-400 hover:bg-white/5 hover:text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white')}`}>
    <div className="flex items-center space-x-3"><Icon size={18} strokeWidth={active ? 2.5 : 2} /><span className="font-bold text-[12px] uppercase tracking-wider">{label}</span></div>
    {count > 0 && <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${active ? 'bg-white text-emerald-500' : (countColor === 'amber' ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-white')}`}>{count}</span>}
  </button>
);

const OverviewCard = ({ icon: Icon, label, value, color, isDarkMode, onClick }: any) => (
  <div 
    onClick={onClick}
    className={`p-6 border rounded-2xl space-y-4 shadow-sm group hover:shadow-md transition-all cursor-pointer ${isDarkMode ? 'bg-brand-dark border-emerald-500/10' : 'bg-white border-slate-100'} ${onClick ? 'hover:border-emerald-500/50 active:scale-[0.98]' : ''}`}
  >
     <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color === 'emerald' ? 'bg-emerald-500/10 text-emerald-500' : color === 'blue' ? 'bg-blue-500/10 text-blue-500' : 'bg-amber-500/10 text-amber-500'} shadow-sm`}><Icon size={24} strokeWidth={2.5} /></div>
     <div className="space-y-1"><p className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">{label}</p><p className={`text-3xl font-display font-extrabold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{value}</p></div>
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
                className={`w-[58px] shrink-0 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${d.open ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}
              >
                {d.open ? 'Aperto' : 'Chiuso'}
              </button>
              {d.open ? (
                <>
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    <input type="time" value={d.from} onChange={e => set(key, 'from', e.target.value)}
                      className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-emerald-500" />
                    <span className="text-slate-300 text-xs shrink-0">→</span>
                    <input type="time" value={d.to} onChange={e => set(key, 'to', e.target.value)}
                      className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-emerald-500" />
                  </div>
                  {!hasSlot2 && (
                    <button type="button" onClick={() => addSlot(key)} title="Aggiungi secondo orario"
                      className="shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-xs font-black hover:bg-emerald-500/20 hover:text-emerald-600 transition-all">+</button>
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
                    className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-emerald-500" />
                  <span className="text-slate-300 text-xs shrink-0">→</span>
                  <input type="time" value={d.to2 || ''} onChange={e => set(key, 'to2', e.target.value)}
                    className="flex-1 min-w-0 p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold outline-none focus:border-emerald-500" />
                </div>
                <button type="button" onClick={() => removeSlot(key)} title="Rimuovi secondo orario"
                  className="shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-xs font-black hover:bg-rose-500/20 hover:text-rose-500 transition-all">−</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default PharmacyDashboard;
