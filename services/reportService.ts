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
// Layout constants
// ─────────────────────────────────────────────────────────────────────────────
const PW   = 210;           // page width mm
const PH   = 297;           // page height mm
const ML   = 14;            // left/right margin
const CW   = PW - ML * 2;  // content width = 182
const HDRH = 20;            // header band height + gap (content starts at HDRH+4)
const BOT  = 18;            // bottom safe zone for footer

// ─────────────────────────────────────────────────────────────────────────────
// Colour palette (RGB tuples)
// ─────────────────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const EMERALD: RGB = [16,  185, 129];
const BLUE:    RGB = [59,  130, 246];
const INDIGO:  RGB = [99,  102, 241];
const SLATE:   RGB = [30,   41,  59];
const MUTED:   RGB = [100, 116, 139];
const BORDER:  RGB = [203, 213, 225];
const LITE:    RGB = [241, 245, 249];
const WHITE:   RGB = [255, 255, 255];
const GREEN:   RGB = [22,  163,  74];
const AMBER:   RGB = [217, 119,   6];
const RED:     RGB = [220,  38,  38];
const AMBER_BG: RGB = [254, 252, 232];
const AMBER_BD: RGB = [251, 191,  36];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function cy(doc: jsPDF): number {
  return (doc as any).lastAutoTable?.finalY ?? 0;
}

/** Return Y after new page. Content always starts below header band. */
function newPage(doc: jsPDF): number {
  doc.addPage();
  return HDRH + 6;   // 26 – safely below the 20mm header
}

function needSpace(doc: jsPDF, y: number, need: number): number {
  if (y + need > PH - BOT) return newPage(doc);
  return y;
}

function rgb(doc: jsPDF, method: 'fill' | 'draw' | 'text', c: RGB) {
  if (method === 'fill') doc.setFillColor(c[0], c[1], c[2]);
  else if (method === 'draw') doc.setDrawColor(c[0], c[1], c[2]);
  else doc.setTextColor(c[0], c[1], c[2]);
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-page chrome
// ─────────────────────────────────────────────────────────────────────────────

function drawHeader(doc: jsPDF, page: number, total: number) {
  // Green bar
  rgb(doc, 'fill', EMERALD);
  doc.rect(0, 0, PW, 16, 'F');

  // Brand
  doc.setFontSize(11);
  rgb(doc, 'text', WHITE);
  doc.setFont('helvetica', 'bold');
  doc.text('PharmaVia', ML, 11);

  // Right: title + page
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text('DIARIO CLINICO – Terapia e Parametri Vitali', PW - ML, 7.5, { align: 'right' });
  doc.text('Pagina ' + page + ' di ' + total, PW - ML, 13.5, { align: 'right' });

  // Thin grey rule
  rgb(doc, 'fill', LITE);
  doc.rect(0, 16, PW, 2, 'F');
}

function drawFooter(doc: jsPDF) {
  const y = PH - 8;
  rgb(doc, 'draw', BORDER);
  doc.setLineWidth(0.25);
  doc.line(ML, y - 2, PW - ML, y - 2);
  doc.setFontSize(6);
  rgb(doc, 'text', MUTED);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'PharmaVia · Enisa Abazaj · P.IVA IT02695860391 · supporto@pharmavia.it' +
    '  —  NON SOSTITUISCE DIAGNOSI O PRESCRIZIONE MEDICA.',
    PW / 2, y, { align: 'center' }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Section heading band
// ─────────────────────────────────────────────────────────────────────────────

function section(doc: jsPDF, y: number, title: string, color: RGB = EMERALD): number {
  y = needSpace(doc, y, 12);
  rgb(doc, 'fill', color);
  doc.rect(ML, y, CW, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  rgb(doc, 'text', WHITE);
  doc.text(title.toUpperCase(), ML + 3, y + 5);
  rgb(doc, 'text', SLATE);
  return y + 9;
}

// ─────────────────────────────────────────────────────────────────────────────
// Patient identification block
// ─────────────────────────────────────────────────────────────────────────────

function drawPatient(
  doc: jsPDF,
  patient: UserProfile,
  now: Date,
  period: string,
  periodDays: number
): number {
  const sy = 22;

  // Outer border
  rgb(doc, 'draw', BORDER);
  doc.setLineWidth(0.35);
  doc.rect(ML, sy, CW, 36, 'S');

  // Left accent bar
  rgb(doc, 'fill', EMERALD);
  doc.rect(ML, sy, 3, 36, 'F');

  // Title
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  rgb(doc, 'text', EMERALD);
  doc.text('IDENTIFICAZIONE PAZIENTE', ML + 5, sy + 5);

  const c1 = ML + 5;
  const c2 = ML + 68;
  const c3 = ML + 128;

  // Row 1 labels
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  rgb(doc, 'text', MUTED);
  doc.text('Cognome e Nome', c1, sy + 12);
  doc.text('Codice Fiscale', c2, sy + 12);
  doc.text('Data di Nascita', c3, sy + 12);

  // Row 1 values
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  rgb(doc, 'text', SLATE);
  doc.text(patient.name || '—', c1, sy + 18);
  doc.text((patient.taxCode || '—').toUpperCase(), c2, sy + 18);

  const dob = patient.taxCode ? extractBirthDateFromCF(patient.taxCode) : null;
  const dobStr = dob ? format(dob, 'dd/MM/yyyy') : '—';
  const ageStr = dob ? ' (' + differenceInYears(now, dob) + ' anni)' : '';
  doc.text(dobStr + ageStr, c3, sy + 18);

  // Row 2 labels
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  rgb(doc, 'text', MUTED);
  doc.text('Telefono', c1, sy + 24);
  doc.text('Email', c2, sy + 24);
  doc.text('Periodo di riferimento', c3, sy + 24);

  // Row 2 values
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  rgb(doc, 'text', SLATE);
  doc.text(patient.phone || '—', c1, sy + 30);
  doc.text(patient.email || '—', c2, sy + 30);
  doc.text(period, c3, sy + 30);

  // Row 3 – medico curante
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  rgb(doc, 'text', MUTED);
  doc.text('Medico curante (da compilare):', c1, sy + 35);
  rgb(doc, 'draw', BORDER);
  doc.setLineWidth(0.25);
  doc.line(c1 + 42, sy + 36, c2 + 55, sy + 36);

  // Generated timestamp (top right)
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6);
  rgb(doc, 'text', MUTED);
  doc.text('Generato: ' + format(now, 'dd MMMM yyyy HH:mm', { locale: it }), PW - ML, sy + 4, { align: 'right' });

  return sy + 40;   // next Y
}

// ─────────────────────────────────────────────────────────────────────────────
// Vital classification helpers
// ─────────────────────────────────────────────────────────────────────────────

function parseBP(v: VitalRecord): { sys: number; dia: number } | null {
  const dia = parseFloat((v.unit || '').split('/')[1] ?? '');
  if (isNaN(dia)) return null;
  return { sys: v.value, dia };
}

function bpLabel(sys: number, dia: number): string {
  if (sys < 120 && dia < 80)  return 'Ottimale';
  if (sys < 130 && dia < 80)  return 'Normale';
  if (sys < 140 || dia < 90)  return 'Alto-normale';
  if (sys < 160 || dia < 100) return 'Ipertensione grado 1';
  return 'Ipertensione grado 2+';
}
function bpColor(sys: number, dia: number): RGB {
  if (sys < 130 && dia < 80)  return GREEN;
  if (sys < 140 || dia < 90)  return AMBER;
  return RED;
}

function glucoseLabel(v: number): string {
  if (v < 70)   return 'Ipoglicemia';
  if (v <= 100) return 'Normale (digiuno)';
  if (v <= 125) return 'Pre-diabete';
  return 'Iperglicemia';
}
function glucoseColor(v: number): RGB {
  if (v < 70 || v > 125) return RED;
  if (v > 100)           return AMBER;
  return GREEN;
}

function tempLabel(v: number): string {
  if (v < 36.1)  return 'Ipotermia';
  if (v <= 37.2) return 'Normale';
  if (v <= 37.5) return 'Subfebbre';
  return 'Febbre';
}
function tempColor(v: number): RGB {
  if (v < 36.1 || v > 37.5) return RED;
  if (v > 37.2)              return AMBER;
  return GREEN;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export
// ─────────────────────────────────────────────────────────────────────────────

export const generateHealthReport = async (
  data: ReportData,
  periodDays = 30
) => {
  const { patient, vitals, medications, doses } = data;
  const now      = new Date();
  const start    = subDays(now, periodDays);
  const startStr = format(start, 'yyyy-MM-dd');
  const period   = format(start, 'dd/MM/yyyy') + ' — ' + format(now, 'dd/MM/yyyy') + ' (' + periodDays + ' giorni)';

  const pVitals = vitals.filter(v => v.patientId === patient.id);
  const pMeds   = medications.filter(m => m.patientId === patient.id && !m.isArchived);
  const pArch   = medications.filter(m => m.patientId === patient.id && m.isArchived);
  const pDoses  = doses.filter(d => d.patientId === patient.id && d.date >= startStr);

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

  // Page 1 header + patient block
  drawHeader(doc, 1, 1);   // placeholder – re-drawn at end with correct total
  let y = drawPatient(doc, patient, now, period, periodDays);

  // ── SEZIONE 1: TERAPIA ─────────────────────────────────────────────────────
  y = section(doc, y, 'Sezione 1 — Terapia Farmacologica in Corso');

  if (pMeds.length > 0) {
    const rows: string[][] = pMeds.map(m => [
      m.name,
      m.dosage,
      m.frequency === 'daily' ? 'Giornaliera'
        : m.frequency === 'weekly' ? 'Settimanale'
        : 'Personalizzata',
      m.times.join(', '),
      m.days?.length ? m.days.join(', ') : 'Ogni giorno',
      m.instructions || '—',
      m.totalDoses > 0 ? m.remainingDoses + '/' + m.totalDoses : '—',
    ]);

    autoTable(doc, {
      startY: y,
      head: [['Farmaco', 'Dosaggio', 'Frequenza', 'Orari', 'Giorni', 'Istruzioni', 'Scorte']],
      body: rows,
      theme: 'grid',
      margin: { left: ML, right: ML },
      headStyles: {
        fillColor: EMERALD, textColor: WHITE,
        fontSize: 7, fontStyle: 'bold', cellPadding: 2,
      },
      bodyStyles: { fontSize: 7, cellPadding: 2, textColor: SLATE },
      alternateRowStyles: { fillColor: [248, 250, 252] as RGB },
      columnStyles: {
        0: { cellWidth: 36, fontStyle: 'bold' },
        1: { cellWidth: 22 },
        2: { cellWidth: 24 },
        3: { cellWidth: 20 },
        4: { cellWidth: 24 },
        5: { cellWidth: 42 },
        6: { cellWidth: 14, halign: 'center' },
      },
    });
    y = cy(doc) + 5;
  } else {
    doc.setFontSize(8); rgb(doc, 'text', MUTED);
    doc.text('Nessuna terapia attiva registrata.', ML, y + 5);
    y += 10;
  }

  if (pArch.length > 0) {
    y = needSpace(doc, y, 8);
    doc.setFontSize(6.5); doc.setFont('helvetica', 'italic'); rgb(doc, 'text', MUTED);
    doc.text('Farmaci archiviati: ' + pArch.map(m => m.name).join(', '), ML, y);
    doc.setFont('helvetica', 'normal');
    y += 6;
  }

  // ── SEZIONE 2: ADERENZA ────────────────────────────────────────────────────
  y = needSpace(doc, y, 20);
  y = section(doc, y, 'Sezione 2 — Aderenza Terapeutica (' + periodDays + ' giorni)', BLUE);

  if (pDoses.length > 0 && pMeds.length > 0) {

    // Summary table: one row per medicine
    const sumRows: (string | number)[][] = pMeds.map(med => {
      const md = pDoses.filter(d => d.medicationId === med.id);
      const taken   = md.filter(d => d.status === DoseStatus.TAKEN).length;
      const missed  = md.filter(d => d.status === DoseStatus.MISSED).length;
      const sched   = md.filter(d => d.status === DoseStatus.SCHEDULED).length;
      const total   = md.length;
      const pct     = total > 0 ? Math.round((taken / total) * 100) : 100;
      return [med.name, med.dosage, total, taken, missed, sched, pct + '%'];
    });

    autoTable(doc, {
      startY: y,
      head: [['Farmaco', 'Dosaggio', 'Dosi totali', 'Assunte ✓', 'Saltate ✗', 'Pianificate', 'Aderenza']],
      body: sumRows,
      theme: 'grid',
      margin: { left: ML, right: ML },
      headStyles: {
        fillColor: BLUE, textColor: WHITE,
        fontSize: 7, fontStyle: 'bold', cellPadding: 2,
      },
      bodyStyles: { fontSize: 7.5, cellPadding: 2.5, textColor: SLATE },
      alternateRowStyles: { fillColor: [248, 250, 252] as RGB },
      columnStyles: {
        0: { cellWidth: 45, fontStyle: 'bold' },
        1: { cellWidth: 25 },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 20, halign: 'center' },
        4: { cellWidth: 20, halign: 'center' },
        5: { cellWidth: 22, halign: 'center' },
        6: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (d: any) => {
        if (d.section === 'body' && d.column.index === 6) {
          const pct = parseInt(d.cell.raw as string);
          if      (pct >= 80) d.cell.styles.textColor = GREEN;
          else if (pct >= 60) d.cell.styles.textColor = AMBER;
          else                d.cell.styles.textColor = RED;
        }
      },
    });
    y = cy(doc) + 6;

    // Daily detail – rows = one per medicine, cols = dates in period
    // Cap to last 14 days for readability
    const calDays = Math.min(periodDays, 14);
    const dateList: string[] = [];
    for (let i = calDays - 1; i >= 0; i--) {
      dateList.push(format(subDays(now, i), 'yyyy-MM-dd'));
    }
    const dateLabels = dateList.map(d => format(new Date(d), 'dd/MM'));

    y = needSpace(doc, y, 18);
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); rgb(doc, 'text', SLATE);
    doc.text(
      'Dettaglio giornaliero — Ultimi ' + calDays + ' giorni  (✓ = tutte assunte  ○ = parziale  ✗ = nessuna  — = non prevista)',
      ML, y
    );
    doc.setFont('helvetica', 'normal');
    y += 5;

    const calColW = (CW - 50) / calDays;    // 50mm for the medicine name column
    const calRows: string[][] = pMeds.map(med => {
      const row = [med.name + '\n' + med.dosage];
      for (const day of dateList) {
        const dayDoses = pDoses.filter(d => d.medicationId === med.id && d.date === day);
        if (dayDoses.length === 0)   { row.push('—'); continue; }
        const taken = dayDoses.filter(d => d.status === DoseStatus.TAKEN).length;
        const total = dayDoses.length;
        if (taken === total)    row.push('✓');
        else if (taken === 0)   row.push('✗');
        else                    row.push(taken + '/' + total);
      }
      return row;
    });

    const calColStyles: Record<number, object> = { 0: { cellWidth: 50, fontStyle: 'bold', fontSize: 6.5 } };
    for (let i = 0; i < calDays; i++) {
      calColStyles[i + 1] = { cellWidth: calColW, halign: 'center', fontSize: 7 };
    }

    autoTable(doc, {
      startY: y,
      head: [['Farmaco / Dosaggio', ...dateLabels]],
      body: calRows,
      theme: 'plain',
      margin: { left: ML, right: ML },
      headStyles: {
        fillColor: LITE, textColor: MUTED,
        fontSize: 6.5, fontStyle: 'bold', cellPadding: 1.5, halign: 'center',
      },
      bodyStyles: { cellPadding: 1.5, textColor: SLATE },
      columnStyles: calColStyles,
      didParseCell: (d: any) => {
        if (d.section === 'body' && d.column.index > 0) {
          const v = d.cell.raw as string;
          if      (v === '✓') { d.cell.styles.textColor = GREEN; d.cell.styles.fontStyle = 'bold'; }
          else if (v === '✗') { d.cell.styles.textColor = RED;   d.cell.styles.fontStyle = 'bold'; }
          else if (v === '—') { d.cell.styles.textColor = MUTED; }
          else                { d.cell.styles.textColor = AMBER; d.cell.styles.fontStyle = 'bold'; }
        }
      },
    });
    y = cy(doc) + 6;
  } else {
    doc.setFontSize(8); rgb(doc, 'text', MUTED);
    doc.text('Nessun dato di aderenza nel periodo selezionato.', ML, y + 5);
    y += 10;
  }

  // ── SEZIONE 3: PARAMETRI VITALI ────────────────────────────────────────────
  y = needSpace(doc, y, 20);
  y = section(doc, y, 'Sezione 3 — Parametri Vitali (ultimi ' + periodDays + ' giorni)', INDIGO);

  const vitalDefs = [
    {
      type: VitalType.PRESSURE,
      label: 'Pressione Arteriosa',
      unit: 'mmHg',
      ref: 'Riferimento: Ottimale <120/<80 · Normale <130/<80 · Alto-normale 130-139/85-89 · ≥140/90 = Ipertensione',
    },
    {
      type: VitalType.GLUCOSE,
      label: 'Glicemia',
      unit: 'mg/dL',
      ref: 'Riferimento: Normale 70–100 mg/dL (digiuno) · Pre-diabete 101–125 · Iperglicemia ≥126 · Ipoglicemia <70',
    },
    {
      type: VitalType.WEIGHT,
      label: 'Peso Corporeo',
      unit: 'kg',
      ref: 'Annotare la statura per il calcolo dell\'IMC.',
    },
    {
      type: VitalType.TEMP,
      label: 'Temperatura Corporea',
      unit: '°C',
      ref: 'Riferimento: Normale 36.1–37.2°C · Subfebbre 37.3–37.5°C · Febbre >37.5°C · Ipotermia <36.1°C',
    },
  ];

  for (const vd of vitalDefs) {
    // All readings within period, most recent first
    const recs = pVitals
      .filter(v => v.type === vd.type && v.timestamp >= start.getTime())
      .sort((a, b) => b.timestamp - a.timestamp);

    y = needSpace(doc, y, 22);

    // Sub-section heading
    doc.setFontSize(8.5); doc.setFont('helvetica', 'bold');
    rgb(doc, 'text', INDIGO);
    doc.text('▸ ' + vd.label + '  (' + vd.unit + ')', ML, y);

    doc.setFontSize(6.5); doc.setFont('helvetica', 'italic');
    rgb(doc, 'text', MUTED);
    doc.text(vd.ref, ML, y + 5);
    doc.setFont('helvetica', 'normal');
    y += 8;

    if (recs.length === 0) {
      doc.setFontSize(7.5); rgb(doc, 'text', MUTED);
      doc.text('Nessuna rilevazione nel periodo selezionato.', ML, y + 3);
      y += 10;
      continue;
    }

    // Latest value badge
    const latest = recs[0];
    let badgeText = '';
    let badgeLabel = '';
    let badgeColor: RGB = EMERALD;

    if (vd.type === VitalType.PRESSURE) {
      const bp = parseBP(latest);
      if (bp) {
        badgeText  = bp.sys + ' / ' + bp.dia + ' mmHg';
        badgeLabel = bpLabel(bp.sys, bp.dia);
        badgeColor = bpColor(bp.sys, bp.dia);
      }
    } else if (vd.type === VitalType.GLUCOSE) {
      badgeText  = latest.value + ' mg/dL';
      badgeLabel = glucoseLabel(latest.value);
      badgeColor = glucoseColor(latest.value);
    } else if (vd.type === VitalType.WEIGHT) {
      badgeText  = latest.value + ' kg';
      badgeLabel = format(new Date(latest.timestamp), 'dd/MM/yyyy');
      badgeColor = INDIGO;
    } else {
      badgeText  = latest.value + ' °C';
      badgeLabel = tempLabel(latest.value);
      badgeColor = tempColor(latest.value);
    }

    // Draw badge (top-right of the section)
    const bx = PW - ML - 44;
    const by = y - 8;
    rgb(doc, 'fill', badgeColor);
    doc.roundedRect(bx, by, 44, 12, 2, 2, 'F');
    doc.setFontSize(8.5); doc.setFont('helvetica', 'bold');
    rgb(doc, 'text', WHITE);
    doc.text(badgeText, bx + 2, by + 5.5);
    doc.setFontSize(6); doc.setFont('helvetica', 'normal');
    doc.text(badgeLabel, bx + 2, by + 10);
    rgb(doc, 'text', SLATE);

    // Build table rows
    const tRows: string[][] = recs.map(v => {
      const d  = format(new Date(v.timestamp), 'dd/MM/yyyy');
      const t  = format(new Date(v.timestamp), 'HH:mm');
      if (vd.type === VitalType.PRESSURE) {
        const bp = parseBP(v);
        if (!bp) return [d, t, v.value + ' mmHg', '120 / 80', '—'];
        return [d, t, bp.sys + ' / ' + bp.dia, '120 / 80', bpLabel(bp.sys, bp.dia)];
      }
      if (vd.type === VitalType.GLUCOSE) return [d, t, v.value + ' mg/dL', '70–100', glucoseLabel(v.value)];
      if (vd.type === VitalType.WEIGHT)  return [d, t, v.value + ' kg', '—', '—'];
      return [d, t, v.value + ' °C', '36.1–37.2', tempLabel(v.value)];
    });

    // Color lookup for evaluation column (col 4)
    const evalColors: RGB[] = recs.map(v => {
      if (vd.type === VitalType.PRESSURE) {
        const bp = parseBP(v);
        return bp ? bpColor(bp.sys, bp.dia) : SLATE;
      }
      if (vd.type === VitalType.GLUCOSE) return glucoseColor(v.value);
      if (vd.type === VitalType.TEMP)    return tempColor(v.value);
      return INDIGO;
    });

    autoTable(doc, {
      startY: y,
      head: [['Data', 'Ora', 'Valore', 'Riferimento', 'Valutazione clinica']],
      body: tRows,
      theme: 'grid',
      margin: { left: ML, right: ML + 48 },   // leave space for badge
      headStyles: {
        fillColor: LITE, textColor: MUTED,
        fontSize: 7, fontStyle: 'bold', cellPadding: 2,
      },
      bodyStyles: { fontSize: 7.5, cellPadding: 2, textColor: SLATE },
      alternateRowStyles: { fillColor: [249, 250, 251] as RGB },
      columnStyles: {
        0: { cellWidth: 21 },
        1: { cellWidth: 14 },
        2: { cellWidth: 28, fontStyle: 'bold' },
        3: { cellWidth: 24, textColor: MUTED },
        4: { cellWidth: 45 },
      },
      didParseCell: (d: any) => {
        if (d.section === 'body' && d.column.index === 4) {
          const idx = d.row.index;
          if (idx >= 0 && idx < evalColors.length) {
            d.cell.styles.textColor = evalColors[idx];
            d.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });
    y = cy(doc) + 5;

    // Statistics row
    if (recs.length > 1) {
      y = needSpace(doc, y, 8);
      const vals = recs.map(v => v.value);
      const mn  = Math.min(...vals).toFixed(1);
      const mx  = Math.max(...vals).toFixed(1);
      const avg = (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
      doc.setFontSize(7); doc.setFont('helvetica', 'italic');
      rgb(doc, 'text', MUTED);
      doc.text(
        'Rilevazioni nel periodo: ' + recs.length +
        '  ·  Min: ' + mn + '  ·  Max: ' + mx + '  ·  Media: ' + avg + ' ' + vd.unit,
        ML, y
      );
      doc.setFont('helvetica', 'normal');
      y += 7;
    }
  }

  // ── SEZIONE 4: NOTE ────────────────────────────────────────────────────────
  y = needSpace(doc, y, 38);
  y = section(doc, y, 'Sezione 4 — Note del Medico (da completare in visita)', MUTED);

  rgb(doc, 'draw', BORDER);
  doc.setLineWidth(0.25);
  for (let i = 0; i < 6; i++) {
    doc.line(ML, y + i * 7 + 4, PW - ML, y + i * 7 + 4);
  }
  y += 48;

  // Disclaimer
  y = needSpace(doc, y, 20);
  rgb(doc, 'fill', AMBER_BG);
  rgb(doc, 'draw', AMBER_BD);
  doc.setLineWidth(0.35);
  doc.rect(ML, y, CW, 16, 'FD');
  doc.setFontSize(6.5); doc.setFont('helvetica', 'bold');
  doc.setTextColor(146, 64, 14);
  doc.text('⚠  AVVISO IMPORTANTE', ML + 3, y + 5);
  doc.setFont('helvetica', 'normal');
  const disc =
    'Il documento è generato automaticamente da PharmaVia sulla base dei dati inseriti dall\'utente o dai caregiver. ' +
    'Non sostituisce la diagnosi, la prescrizione medica o il parere di un professionista sanitario. ' +
    'PharmaVia è uno strumento di supporto all\'aderenza terapeutica, non un dispositivo medico (MDR 2017/745/UE).';
  doc.text(doc.splitTextToSize(disc, CW - 6), ML + 3, y + 10);

  // ── Re-draw chrome on every page ──────────────────────────────────────────
  const np = doc.getNumberOfPages();
  for (let p = 1; p <= np; p++) {
    doc.setPage(p);
    drawHeader(doc, p, np);
    drawFooter(doc);
  }

  // Save
  const name = (patient.name || 'paziente').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  doc.save('PharmaVia_Report_' + name + '_' + format(now, 'yyyyMMdd') + '.pdf');
};
