import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, subDays, differenceInYears } from 'date-fns';
import { it } from 'date-fns/locale/it';
import { VitalRecord, Medication, Dose, UserProfile, VitalType, DoseStatus } from '../types';
import { extractBirthDateFromCF } from '../utils/codiceFiscale';

export interface ReportData {
  patient: UserProfile;
  vitals: VitalRecord[];
  medications: Medication[];
  doses: Dose[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout
// ─────────────────────────────────────────────────────────────────────────────
const PW   = 210;
const PH   = 297;
const ML   = 14;
const CW   = PW - ML * 2;  // 182 mm
const HDRH = 22;            // header height – content starts at HDRH+4 = 26
const BOT  = 16;

// ─────────────────────────────────────────────────────────────────────────────
// Monochrome-first palette  (emerald only for header/logo accents)
// ─────────────────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const EME:  RGB = [16,  185, 129];   // emerald-500  — header & logo only
const BLK:  RGB = [0,   0,   0];     // section headings
const DARK: RGB = [30,  41,  59];    // body text
const MID:  RGB = [71,  85, 105];    // secondary labels
const MUTE: RGB = [148, 163, 184];   // muted / placeholders
const LINE: RGB = [226, 232, 240];   // borders / rules
const ALTB: RGB = [248, 250, 252];   // alternate row background
const WHT:  RGB = [255, 255, 255];

// ─────────────────────────────────────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────────────────────────────────────
function cy(doc: jsPDF): number {
  return (doc as any).lastAutoTable?.finalY ?? 0;
}
function newPage(doc: jsPDF): number {
  doc.addPage();
  return HDRH + 4;
}
function fit(doc: jsPDF, y: number, need: number): number {
  return y + need > PH - BOT ? newPage(doc) : y;
}
function setC(doc: jsPDF, m: 'fill'|'draw'|'text', c: RGB) {
  if      (m === 'fill') doc.setFillColor(c[0], c[1], c[2]);
  else if (m === 'draw') doc.setDrawColor(c[0], c[1], c[2]);
  else                   doc.setTextColor(c[0], c[1], c[2]);
}

// ─────────────────────────────────────────────────────────────────────────────
// PharmaVia logo  (loads the actual logo PNG; falls back to geometric cross)
// ─────────────────────────────────────────────────────────────────────────────
async function loadLogoBase64(): Promise<string | null> {
  try {
    const resp = await fetch('/pharmavia-logo.png');
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch { return null; }
}

function drawFallbackLogo(doc: jsPDF, x: number, y: number, size: number) {
  doc.setFillColor(10, 150, 100);
  doc.roundedRect(x, y, size, size, 1.5, 1.5, 'F');
  const cw = size * 0.22;
  const cx = x + size / 2;
  const cy2 = y + size / 2;
  doc.setFillColor(255, 255, 255);
  doc.rect(cx - size * 0.35, cy2 - cw / 2, size * 0.7, cw, 'F');
  doc.rect(cx - cw / 2, y + size * 0.15, cw, size * 0.7, 'F');
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-page chrome
// ─────────────────────────────────────────────────────────────────────────────
function drawPageHeader(doc: jsPDF, page: number, total: number) {
  // Background bar
  setC(doc, 'fill', EME);
  doc.rect(0, 0, PW, HDRH - 2, 'F');
  // Bottom separator
  setC(doc, 'fill', [12, 160, 110]);
  doc.rect(0, HDRH - 2, PW, 2, 'F');

  // Brand name — logo is rendered in the patient block on white background
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', WHT);
  doc.text('PharmaVia', ML, 12);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 240, 220);
  doc.text('La salute condivisa', ML, 17.5);

  // Document title (centred)
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', WHT);
  doc.text('DIARIO CLINICO', PW / 2, 10.5, { align: 'center' });
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 240, 220);
  doc.text('Parametri Vitali & Aderenza Terapeutica', PW / 2, 16, { align: 'center' });

  // Page number (right)
  doc.setFontSize(7);
  setC(doc, 'text', WHT);
  doc.text('Pag. ' + page + ' / ' + total, PW - ML, 10, { align: 'right' });
}

function drawPageFooter(doc: jsPDF) {
  const y = PH - 7;
  setC(doc, 'draw', LINE);
  doc.setLineWidth(0.2);
  doc.line(ML, y - 2, PW - ML, y - 2);
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  setC(doc, 'text', MUTE);
  doc.text(
    'PharmaVia  —  Documento a uso clinico di supporto. Non sostituisce diagnosi, prescrizione medica o parere di professionista sanitario.',
    PW / 2, y, { align: 'center' }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Section heading  (dark text + bottom rule, NO coloured band)
// ─────────────────────────────────────────────────────────────────────────────
function sectionHead(doc: jsPDF, y: number, num: string, title: string): number {
  y = fit(doc, y, 14);
  // Left accent line
  setC(doc, 'fill', EME);
  doc.rect(ML, y, 3, 8, 'F');
  // Number badge
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', EME);
  doc.text(num, ML + 6, y + 5.5);
  // Title
  doc.setFontSize(9.5);
  setC(doc, 'text', BLK);
  doc.text(title.toUpperCase(), ML + 13, y + 5.5);
  // Bottom rule
  setC(doc, 'draw', LINE);
  doc.setLineWidth(0.4);
  doc.line(ML, y + 9, PW - ML, y + 9);
  return y + 12;
}

// Sub-section label (for each vital type)
function subHead(doc: jsPDF, y: number, label: string, info: string): number {
  y = fit(doc, y, 16);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', DARK);
  doc.text(label, ML, y);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'italic');
  setC(doc, 'text', MID);
  // Split long reference text to avoid overflow
  const lines = doc.splitTextToSize(info, CW - 2) as string[];
  lines.forEach((line, i) => doc.text(line, ML, y + 5 + i * 4));
  return y + 5 + lines.length * 4 + 2;
}

// ─────────────────────────────────────────────────────────────────────────────
// Patient identification block
// ─────────────────────────────────────────────────────────────────────────────
function drawPatient(doc: jsPDF, patient: UserProfile, now: Date, period: string, logoB64: string | null): number {
  const sy = HDRH + 4;   // 26 mm

  // Box outline
  setC(doc, 'draw', LINE);
  doc.setLineWidth(0.35);
  doc.rect(ML, sy, CW, 34, 'S');

  // Emerald left tab
  setC(doc, 'fill', EME);
  doc.rect(ML, sy, 2.5, 34, 'F');

  // Title
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', EME);
  doc.text('IDENTIFICAZIONE PAZIENTE', ML + 5, sy + 5);

  const c1 = ML + 5, c2 = ML + 65, c3 = ML + 128;

  // Labels row 1
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  setC(doc, 'text', MUTE);
  doc.text('Cognome e Nome',    c1, sy + 11);
  doc.text('Codice Fiscale',    c2, sy + 11);
  doc.text('Data di Nascita',   c3, sy + 11);

  // Values row 1
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', DARK);
  doc.text(patient.name || '—', c1, sy + 17);
  doc.text((patient.taxCode || '—').toUpperCase(), c2, sy + 17);
  const dob    = patient.taxCode ? extractBirthDateFromCF(patient.taxCode) : null;
  const dobStr = dob ? format(dob, 'dd/MM/yyyy') : '—';
  const ageStr = dob ? '  (' + differenceInYears(now, dob) + ' anni)' : '';
  doc.text(dobStr + ageStr, c3, sy + 17);

  // Labels row 2
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  setC(doc, 'text', MUTE);
  doc.text('Telefono',               c1, sy + 23);
  doc.text('Email',                  c2, sy + 23);
  doc.text('Periodo di riferimento', c3, sy + 23);

  // Values row 2
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', DARK);
  doc.text(patient.phone || '—', c1, sy + 29);
  doc.text(patient.email || '—', c2, sy + 29);
  doc.text(period,                c3, sy + 29);

  // Medico blank line
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  setC(doc, 'text', MUTE);
  doc.text('Medico curante:', c1, sy + 33);
  setC(doc, 'draw', LINE);
  doc.setLineWidth(0.2);
  doc.line(c1 + 24, sy + 33.5, c2 + 50, sy + 33.5);

  // Timestamp top-right — only if no logo, otherwise pushed down a bit
  doc.setFontSize(6);
  doc.setFont('helvetica', 'italic');
  setC(doc, 'text', MUTE);
  const tsY = logoB64 ? sy + 12 : sy + 5;
  doc.text('Generato: ' + format(now, 'dd MMMM yyyy  HH:mm', { locale: it }), PW - ML, tsY, { align: 'right' });

  // PharmaVia logo — top-right of the patient block (on white background)
  if (logoB64) {
    const lh = 8;                  // 8 mm height
    const lw = lh * (1248 / 355); // aspect ratio 1248:355 ≈ 28 mm
    const lx = PW - ML - lw;
    const ly = sy + 2;
    // Ensure a clean white canvas behind the transparent PNG
    doc.setFillColor(255, 255, 255);
    doc.rect(lx - 1, ly - 0.5, lw + 2, lh + 1, 'F');
    doc.addImage(logoB64, 'PNG', lx, ly, lw, lh);
  }

  return sy + 38;
}

// ─────────────────────────────────────────────────────────────────────────────
// Vital helpers (labels only – no colour coding)
// ─────────────────────────────────────────────────────────────────────────────
function parseBP(v: VitalRecord): { sys: number; dia: number } | null {
  const dia = parseFloat((v.unit || '').split('/')[1] ?? '');
  return isNaN(dia) ? null : { sys: v.value, dia };
}
function bpLabel(s: number, d: number): string {
  if (s < 120 && d < 80)  return 'Ottimale';
  if (s < 130 && d < 80)  return 'Normale';
  if (s < 140 || d < 90)  return 'Alto-normale';
  if (s < 160 || d < 100) return 'Ipertensione grado 1';
  return 'Ipertensione grado 2+';
}
function glucoseLabel(v: number): string {
  if (v < 70)   return 'Ipoglicemia  (<70)';
  if (v <= 100) return 'Normale  (70-100)';
  if (v <= 125) return 'Pre-diabete  (101-125)';
  return 'Iperglicemia  (≥126)';
}
function tempLabel(v: number): string {
  if (v < 36.1)  return 'Ipotermia  (<36.1)';
  if (v <= 37.2) return 'Normale  (36.1-37.2)';
  if (v <= 37.5) return 'Subfebbre  (37.3-37.5)';
  return 'Febbre  (>37.5)';
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export
// ─────────────────────────────────────────────────────────────────────────────
export const generateHealthReport = async (
  data: ReportData,
  periodDays = 30,
  selectedVitalTypes: VitalType[] = [VitalType.PRESSURE, VitalType.GLUCOSE, VitalType.WEIGHT, VitalType.TEMP],
  selectedMedId = 'all'
) => {
  const { patient, vitals, medications, doses } = data;
  const now      = new Date();
  const start    = subDays(now, periodDays);
  const startStr = format(start, 'yyyy-MM-dd');
  const period   = format(start, 'dd/MM/yyyy') + ' — ' + format(now, 'dd/MM/yyyy') + '  (' + periodDays + ' giorni)';

  const pVitals = vitals.filter(v => v.patientId === patient.id);
  const pMeds   = medications.filter(m => m.patientId === patient.id && !m.isArchived);
  const pArch   = medications.filter(m => m.patientId === patient.id && m.isArchived);
  const pDoses  = doses.filter(d => d.patientId === patient.id && d.date >= startStr);
  // Medicines to show in adherence section — honours the user's filter
  const reportMeds = selectedMedId === 'all' ? pMeds : pMeds.filter(m => m.id === selectedMedId);

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  // Load the actual logo (async, non-blocking — falls back gracefully)
  const logoB64 = await loadLogoBase64();
  // Placeholder header – re-drawn at end with correct total
  drawPageHeader(doc, 1, 1);
  let y = drawPatient(doc, patient, now, period, logoB64);

  // ────────────────────────────────────────────────────────────────────────────
  // SEZIONE 1 — TERAPIA FARMACOLOGICA
  // ────────────────────────────────────────────────────────────────────────────
  y = sectionHead(doc, y, '1', 'Terapia Farmacologica in Corso');

  if (pMeds.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Farmaco', 'Dosaggio', 'Frequenza', 'Orari', 'Giorni', 'Istruzioni', 'Scorte']],
      body: pMeds.map(m => [
        m.name,
        m.dosage,
        m.frequency === 'daily' ? 'Giornaliera' : m.frequency === 'weekly' ? 'Settimanale' : 'Personalizzata',
        m.times.join(', '),
        m.days?.length ? m.days.join(', ') : 'Ogni giorno',
        m.instructions || '—',
        m.totalDoses > 0 ? m.remainingDoses + ' / ' + m.totalDoses : '—',
      ]),
      theme: 'striped',
      margin: { left: ML, right: ML },
      headStyles: {
        fillColor: DARK, textColor: WHT,
        fontSize: 7, fontStyle: 'bold', cellPadding: 2.5,
      },
      bodyStyles: { fontSize: 7, cellPadding: 2.5, textColor: DARK },
      alternateRowStyles: { fillColor: ALTB },
      columnStyles: {
        0: { cellWidth: 36, fontStyle: 'bold' },
        1: { cellWidth: 22 },
        2: { cellWidth: 24 },
        3: { cellWidth: 20 },
        4: { cellWidth: 22 },
        5: { cellWidth: 44 },
        6: { cellWidth: 14, halign: 'center' },
      },
    });
    y = cy(doc) + 5;
  } else {
    doc.setFontSize(8); setC(doc, 'text', MUTE);
    doc.text('Nessuna terapia attiva registrata.', ML, y + 5);
    y += 10;
  }

  if (pArch.length > 0) {
    y = fit(doc, y, 7);
    doc.setFontSize(6.5); doc.setFont('helvetica', 'italic'); setC(doc, 'text', MUTE);
    doc.text('Farmaci archiviati: ' + pArch.map(m => m.name).join(', '), ML, y);
    doc.setFont('helvetica', 'normal'); y += 6;
  }

  // ────────────────────────────────────────────────────────────────────────────
  // SEZIONE 2 — ADERENZA TERAPEUTICA
  // ────────────────────────────────────────────────────────────────────────────
  y = fit(doc, y, 20);
  y = sectionHead(doc, y, '2', 'Aderenza Terapeutica — Ultimi ' + periodDays + ' Giorni');

  if (reportMeds.length > 0) {
    // Summary per medicine — aderenza calcolata solo su dosi completate (TAKEN/MISSED)
    // Le dosi SCHEDULED (future/non ancora processate) non abbassano la percentuale
    autoTable(doc, {
      startY: y,
      head: [['Farmaco', 'Dosaggio', 'Dosi completate', 'Assunte', 'Saltate', 'Pianificate', 'Aderenza %']],
      body: reportMeds.map(med => {
        const md        = pDoses.filter(d => d.medicationId === med.id);
        const completed = md.filter(d => d.status === DoseStatus.TAKEN || d.status === DoseStatus.MISSED);
        const taken     = completed.filter(d => d.status === DoseStatus.TAKEN).length;
        const missed    = completed.filter(d => d.status === DoseStatus.MISSED).length;
        const sched     = md.filter(d => d.status === DoseStatus.SCHEDULED).length;
        const pct       = completed.length > 0 ? Math.round((taken / completed.length) * 100) : null;
        return [med.name, med.dosage, completed.length, taken, missed, sched, pct !== null ? pct + '%' : 'N/D'];
      }),
      theme: 'striped',
      margin: { left: ML, right: ML },
      headStyles: {
        fillColor: DARK, textColor: WHT,
        fontSize: 7, fontStyle: 'bold', cellPadding: 2.5,
      },
      bodyStyles: { fontSize: 7.5, cellPadding: 2.5, textColor: DARK },
      alternateRowStyles: { fillColor: ALTB },
      columnStyles: {
        0: { cellWidth: 45, fontStyle: 'bold' },
        1: { cellWidth: 25 },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 20, halign: 'center' },
        4: { cellWidth: 20, halign: 'center' },
        5: { cellWidth: 22, halign: 'center' },
        6: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      },
    });
    y = cy(doc) + 6;

    // Dettaglio giornaliero — no colours, plain symbols
    const calDays = Math.min(periodDays, 14);
    const dateList: string[] = [];
    for (let i = calDays - 1; i >= 0; i--) {
      dateList.push(format(subDays(now, i), 'yyyy-MM-dd'));
    }
    const dateLabels = dateList.map(d => format(new Date(d), 'dd/MM'));

    y = fit(doc, y, 16);
    doc.setFontSize(7); doc.setFont('helvetica', 'bold'); setC(doc, 'text', DARK);
    doc.text('Dettaglio giornaliero — ultimi ' + calDays + ' giorni', ML, y);
    doc.setFontSize(6); doc.setFont('helvetica', 'normal'); setC(doc, 'text', MUTE);
    doc.text('SI = dose assunta  NO = dose saltata  — = non prevista  P = parziale', ML, y + 4.5);
    y += 8;

    const calColW = Math.max(9, (CW - 52) / calDays);
    const calColStyles: Record<number, object> = {
      0: { cellWidth: 52, fontStyle: 'bold', fontSize: 6.5 },
    };
    for (let i = 0; i < calDays; i++) {
      calColStyles[i + 1] = { cellWidth: calColW, halign: 'center', fontSize: 7 };
    }

    const calRows: string[][] = reportMeds.map(med => {
      const row = [med.name + '\n' + med.dosage];
      for (const day of dateList) {
        const dd = pDoses.filter(d => d.medicationId === med.id && d.date === day);
        if (dd.length === 0) { row.push('—'); continue; }
        const taken = dd.filter(d => d.status === DoseStatus.TAKEN).length;
        const total = dd.length;
        if (taken === total)  row.push('SI');
        else if (taken === 0) row.push('NO');
        else                  row.push('P');
      }
      return row;
    });

    autoTable(doc, {
      startY: y,
      head: [['Farmaco / Dosaggio', ...dateLabels]],
      body: calRows,
      theme: 'grid',
      margin: { left: ML, right: ML },
      headStyles: {
        fillColor: [245, 247, 250] as RGB,
        textColor: MID,
        fontSize: 6.5, fontStyle: 'bold', cellPadding: 1.5, halign: 'center',
      },
      bodyStyles: { cellPadding: 2, textColor: DARK, fontSize: 7 },
      columnStyles: calColStyles,
    });
    y = cy(doc) + 6;
  } else {
    doc.setFontSize(8); setC(doc, 'text', MUTE);
    doc.text('Nessun dato di aderenza nel periodo selezionato.', ML, y + 5);
    y += 10;
  }

  // ────────────────────────────────────────────────────────────────────────────
  // SEZIONE 3 — PARAMETRI VITALI  (only selected types)
  // ────────────────────────────────────────────────────────────────────────────
  if (selectedVitalTypes.length > 0) {
    y = fit(doc, y, 20);
    y = sectionHead(doc, y, '3', 'Parametri Vitali — Ultimi ' + periodDays + ' Giorni');

    const vitalDefs = [
      {
        type: VitalType.PRESSURE,
        label: 'Pressione Arteriosa',
        ref: 'Valori di riferimento  —  Ottimale: <120/<80 mmHg  ·  Normale: <130/<80  ·  Alto-normale: 130-139/85-89  ·  Ipertensione grado 1: 140-159/90-99  ·  Grado 2+: ≥160/≥100',
      },
      {
        type: VitalType.GLUCOSE,
        label: 'Glicemia',
        ref: 'Valori di riferimento (digiuno)  —  Normale: 70-100 mg/dL  ·  Pre-diabete: 101-125  ·  Iperglicemia: ≥126  ·  Ipoglicemia: <70',
      },
      {
        type: VitalType.WEIGHT,
        label: 'Peso Corporeo',
        ref: 'Registrare la statura per il calcolo dell\'IMC.',
      },
      {
        type: VitalType.TEMP,
        label: 'Temperatura Corporea',
        ref: 'Valori di riferimento  —  Normale: 36.1-37.2°C  ·  Subfebbre: 37.3-37.5°C  ·  Febbre: >37.5°C  ·  Ipotermia: <36.1°C',
      },
    ].filter(d => selectedVitalTypes.includes(d.type));

    for (const vd of vitalDefs) {
      const recs = pVitals
        .filter(v => v.type === vd.type && v.timestamp >= start.getTime())
        .sort((a, b) => b.timestamp - a.timestamp);

      y = fit(doc, y, 24);
      y = subHead(doc, y, vd.label, vd.ref);

      if (recs.length === 0) {
        doc.setFontSize(7.5); setC(doc, 'text', MUTE);
        doc.text('Nessuna rilevazione nel periodo selezionato.', ML, y + 3);
        y += 9; continue;
      }

      // Latest value inline summary (no overlapping badge)
      const latest = recs[0];
      let latestStr = '';
      if (vd.type === VitalType.PRESSURE) {
        const bp = parseBP(latest);
        latestStr = bp ? 'Ultima rilevazione: ' + bp.sys + ' / ' + bp.dia + ' mmHg  (' + bpLabel(bp.sys, bp.dia) + ')' : '';
      } else if (vd.type === VitalType.GLUCOSE) {
        latestStr = 'Ultima rilevazione: ' + latest.value + ' mg/dL  (' + glucoseLabel(latest.value) + ')';
      } else if (vd.type === VitalType.WEIGHT) {
        latestStr = 'Ultima rilevazione: ' + latest.value + ' kg  (' + format(new Date(latest.timestamp), 'dd/MM/yyyy') + ')';
      } else {
        latestStr = 'Ultima rilevazione: ' + latest.value + ' °C  (' + tempLabel(latest.value) + ')';
      }

      if (latestStr) {
        y = fit(doc, y, 6);
        doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); setC(doc, 'text', DARK);
        doc.text(latestStr, ML, y);
        doc.setFont('helvetica', 'normal');
        y += 5;
      }

      // History table
      const tRows: string[][] = recs.map(v => {
        const d = format(new Date(v.timestamp), 'dd/MM/yyyy');
        const t = format(new Date(v.timestamp), 'HH:mm');
        if (vd.type === VitalType.PRESSURE) {
          const bp = parseBP(v);
          if (!bp) return [d, t, v.value + ' mmHg', '120 / 80', '—'];
          return [d, t, bp.sys + ' / ' + bp.dia, '120 / 80', bpLabel(bp.sys, bp.dia)];
        }
        if (vd.type === VitalType.GLUCOSE) return [d, t, v.value + ' mg/dL', '70 – 100', glucoseLabel(v.value)];
        if (vd.type === VitalType.WEIGHT)  return [d, t, v.value + ' kg', '—', '—'];
        return [d, t, v.value + ' °C', '36.1 – 37.2', tempLabel(v.value)];
      });

      autoTable(doc, {
        startY: y,
        head: [['Data', 'Ora', 'Valore', 'Riferimento', 'Valutazione clinica']],
        body: tRows,
        theme: 'striped',
        margin: { left: ML, right: ML },
        headStyles: {
          fillColor: DARK, textColor: WHT,
          fontSize: 7, fontStyle: 'bold', cellPadding: 2,
        },
        bodyStyles: { fontSize: 7.5, cellPadding: 2, textColor: DARK },
        alternateRowStyles: { fillColor: ALTB },
        columnStyles: {
          0: { cellWidth: 22 },
          1: { cellWidth: 14 },
          2: { cellWidth: 32, fontStyle: 'bold' },
          3: { cellWidth: 28, textColor: MID },
          4: { cellWidth: 86 },
        },
      });
      y = cy(doc) + 4;

      // Statistics line
      if (recs.length > 1) {
        const vals = recs.map(v => v.value);
        const mn  = Math.min(...vals).toFixed(1);
        const mx  = Math.max(...vals).toFixed(1);
        const avg = (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
        y = fit(doc, y, 7);
        doc.setFontSize(7); doc.setFont('helvetica', 'italic'); setC(doc, 'text', MID);
        doc.text(
          recs.length + ' rilevazioni nel periodo  ·  Min: ' + mn + '  ·  Max: ' + mx + '  ·  Media: ' + avg,
          ML, y
        );
        doc.setFont('helvetica', 'normal');
        y += 6;
      }
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // SEZIONE 4 — NOTE DEL MEDICO
  // ────────────────────────────────────────────────────────────────────────────
  y = fit(doc, y, 40);
  y = sectionHead(doc, y, '4', 'Note del Medico  (da compilare in visita)');

  setC(doc, 'draw', LINE);
  doc.setLineWidth(0.2);
  for (let i = 0; i < 6; i++) {
    doc.line(ML, y + i * 7 + 5, PW - ML, y + i * 7 + 5);
  }
  y += 50;

  // Disclaimer box
  y = fit(doc, y, 18);
  setC(doc, 'fill', ALTB);
  setC(doc, 'draw', LINE);
  doc.setLineWidth(0.3);
  doc.rect(ML, y, CW, 14, 'FD');
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  setC(doc, 'text', MID);
  doc.text('AVVISO', ML + 3, y + 5.5);
  doc.setFont('helvetica', 'normal');
  const disc =
    'Documento generato automaticamente da PharmaVia sulla base dei dati inseriti dall\'utente o dai caregiver. ' +
    'Non sostituisce diagnosi, prescrizione medica o parere di professionista sanitario. ' +
    'PharmaVia non è un dispositivo medico (MDR 2017/745/UE).';
  doc.text(doc.splitTextToSize(disc, CW - 20), ML + 18, y + 5.5);

  // ── Re-draw chrome ────────────────────────────────────────────────────────
  const np = doc.getNumberOfPages();
  for (let p = 1; p <= np; p++) {
    doc.setPage(p);
    drawPageHeader(doc, p, np);
    drawPageFooter(doc);
  }

  const safeName = (patient.name || 'paziente').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  doc.save('PharmaVia_Report_' + safeName + '_' + periodDays + 'g_' + format(now, 'yyyyMMdd') + '.pdf');
};
