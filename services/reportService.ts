import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, subDays, eachDayOfInterval, parseISO, differenceInYears } from 'date-fns';
import { it } from 'date-fns/locale/it';
import { VitalRecord, Medication, Dose, UserProfile, VitalType, DoseStatus } from '../types';
import { extractBirthDateFromCF } from '../utils/codiceFiscale';

interface ReportData {
  patient: UserProfile;
  vitals: VitalRecord[];
  medications: Medication[];
  doses: Dose[];
}

// ── Colours ──────────────────────────────────────────────────────────────────
const C = {
  primary:    [16,  185, 129] as [number, number, number],  // emerald-500
  darkBg:     [15,  23,  42]  as [number, number, number],  // slate-900
  sectionBg:  [241, 245, 249] as [number, number, number],  // slate-100
  headerText: [255, 255, 255] as [number, number, number],
  bodyText:   [30,  41,  59]  as [number, number, number],  // slate-800
  mutedText:  [100, 116, 139] as [number, number, number],  // slate-500
  border:     [203, 213, 225] as [number, number, number],  // slate-300
  white:      [255, 255, 255] as [number, number, number],
  red:        [239, 68,  68]  as [number, number, number],
  amber:      [245, 158, 11]  as [number, number, number],
  green:      [34,  197, 94]  as [number, number, number],
  blue:       [59,  130, 246] as [number, number, number],
};

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 14;
const CONTENT_W = PAGE_W - MARGIN * 2;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getY(doc: jsPDF): number {
  return (doc as any).lastAutoTable?.finalY ?? 0;
}

function newPage(doc: jsPDF): number {
  doc.addPage();
  return MARGIN;
}

function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > PAGE_H - 20) return newPage(doc);
  return y;
}

/** Draw the green header band (used on every page). */
function drawPageHeader(doc: jsPDF, pageNum: number, totalPages: number) {
  // Top green bar
  doc.setFillColor(...C.primary);
  doc.rect(0, 0, PAGE_W, 18, 'F');

  // Logo / brand name
  doc.setFontSize(11);
  doc.setTextColor(...C.headerText);
  doc.setFont('helvetica', 'bold');
  doc.text('PharmaVia', MARGIN, 12);

  // Document title (right-aligned)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('DIARIO CLINICO — Terapia e Parametri Vitali', PAGE_W - MARGIN, 8, { align: 'right' });
  doc.text(`Pagina ${pageNum} di ${totalPages}`, PAGE_W - MARGIN, 14, { align: 'right' });

  // Bottom thin accent line
  doc.setFillColor(...C.sectionBg);
  doc.rect(0, 18, PAGE_W, 2, 'F');
}

/** Draw footer on every page. */
function drawPageFooter(doc: jsPDF) {
  const y = PAGE_H - 10;
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y - 3, PAGE_W - MARGIN, y - 3);
  doc.setFontSize(6.5);
  doc.setTextColor(...C.mutedText);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'Documento generato da PharmaVia · Enisa Abazaj · P.IVA IT02695860391 · supporto@pharmavia.it  —  ' +
    'NON SOSTITUISCE LA DIAGNOSI O PRESCRIZIONE MEDICA.',
    PAGE_W / 2, y, { align: 'center' }
  );
}

/** Coloured section heading band. */
function sectionHeading(doc: jsPDF, y: number, title: string, color = C.primary): number {
  y = ensureSpace(doc, y, 12);
  doc.setFillColor(...color);
  doc.rect(MARGIN, y, CONTENT_W, 7, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.headerText);
  doc.text(title.toUpperCase(), MARGIN + 3, y + 5);
  doc.setTextColor(...C.bodyText);
  return y + 9;
}

/** Draw the patient identification block. */
function drawPatientBlock(doc: jsPDF, patient: UserProfile, reportDate: Date, period: string): number {
  const startY = 24;

  // Outer box
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.4);
  doc.rect(MARGIN, startY, CONTENT_W, 38, 'S');

  // Left accent bar
  doc.setFillColor(...C.primary);
  doc.rect(MARGIN, startY, 3, 38, 'F');

  // Box title
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.primary);
  doc.text('IDENTIFICAZIONE PAZIENTE', MARGIN + 6, startY + 5);

  // Fields
  const col1 = MARGIN + 6;
  const col2 = MARGIN + 65;
  const col3 = MARGIN + 122;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...C.mutedText);
  doc.setFontSize(7);

  // Row 1
  doc.text('Cognome e Nome:', col1, startY + 12);
  doc.text('Codice Fiscale:', col2, startY + 12);
  doc.text('Data di nascita:', col3, startY + 12);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.bodyText);
  doc.setFontSize(8);
  doc.text(patient.name || '—', col1, startY + 18);

  const cf = patient.taxCode?.toUpperCase() || '—';
  doc.text(cf, col2, startY + 18);

  const dob = patient.taxCode ? extractBirthDateFromCF(patient.taxCode) : null;
  const dobStr = dob ? format(dob, 'dd/MM/yyyy') : '—';
  const age = dob ? ` (${differenceInYears(reportDate, dob)} anni)` : '';
  doc.text(dobStr + age, col3, startY + 18);

  // Row 2
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...C.mutedText);
  doc.setFontSize(7);
  doc.text('Telefono:', col1, startY + 25);
  doc.text('Email:', col2, startY + 25);
  doc.text('Periodo di riferimento:', col3, startY + 25);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.bodyText);
  doc.setFontSize(8);
  doc.text(patient.phone || '—', col1, startY + 31);
  doc.text(patient.email || '—', col2, startY + 31);
  doc.text(period, col3, startY + 31);

  // Row 3 — Medico curante (empty, for patient to fill)
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...C.mutedText);
  doc.setFontSize(7);
  doc.text('Medico di riferimento:', col1, startY + 36);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(col1 + 32, startY + 37, col2 + 55, startY + 37);

  // Top-right: generated date
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...C.mutedText);
  doc.setFontSize(6.5);
  doc.text(`Generato: ${format(reportDate, 'dd MMMM yyyy, HH:mm', { locale: it })}`, PAGE_W - MARGIN, startY + 5, { align: 'right' });

  return startY + 42;
}

// ── Vital reference ranges ──────────────────────────────────────────────────

function parsePressure(v: VitalRecord): { sys: number; dia: number } | null {
  const dia = parseFloat(v.unit?.split('/')[1] ?? '0');
  return isNaN(dia) ? null : { sys: v.value, dia };
}

function pressureStatus(sys: number, dia: number): string {
  if (sys < 120 && dia < 80) return 'Ottimale';
  if (sys < 130 && dia < 80) return 'Normale';
  if (sys < 140 || dia < 90) return 'Alto-normale';
  if (sys < 160 || dia < 100) return 'Ipertensione I';
  return 'Ipertensione II+';
}
function pressureColor(sys: number, dia: number): [number, number, number] {
  if (sys < 130 && dia < 80) return C.green;
  if (sys < 140 || dia < 90) return C.amber;
  return C.red;
}

function glucoseStatus(v: number): string {
  if (v < 70) return 'Ipoglicemia';
  if (v <= 100) return 'Normale (digiuno)';
  if (v <= 125) return 'Pre-diabete';
  return 'Iperglicemia';
}
function glucoseColor(v: number): [number, number, number] {
  if (v < 70 || v > 125) return C.red;
  if (v > 100) return C.amber;
  return C.green;
}

function tempStatus(v: number): string {
  if (v < 36.1) return 'Ipotermia';
  if (v <= 37.2) return 'Normale';
  if (v <= 37.5) return 'Subfebbre';
  return 'Febbre';
}
function tempColor(v: number): [number, number, number] {
  if (v < 36.1 || v > 37.5) return C.red;
  if (v > 37.2) return C.amber;
  return C.green;
}

// ── Main export ────────────────────────────────────────────────────────────────

export const generateHealthReport = async (data: ReportData) => {
  const { patient, vitals, medications, doses } = data;

  const now = new Date();
  const periodDays = 30;
  const periodStart = subDays(now, periodDays);
  const periodStr =
    `${format(periodStart, 'dd/MM/yyyy')} — ${format(now, 'dd/MM/yyyy')} (${periodDays} giorni)`;

  const patientVitals = vitals.filter(v => v.patientId === patient.id);
  const patientMeds = medications.filter(m => m.patientId === patient.id && !m.isArchived);
  const archivedMeds = medications.filter(m => m.patientId === patient.id && m.isArchived);
  const patientDoses = doses.filter(
    d => d.patientId === patient.id && d.date >= format(periodStart, 'yyyy-MM-dd')
  );

  // ── Build document ─────────────────────────────────────────────────────────
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

  // We'll draw headers/footers after we know the page count, so collect page-drawing calls.
  // jsPDF doesn't support post-render page decoration easily, so we'll use a two-pass approach
  // by drawing headers now (they don't depend on total count) and filling in totals at the end.

  let totalEstimatedPages = 1;
  // -- Page 1 -----------------------------------------------------------------
  drawPageHeader(doc, 1, totalEstimatedPages);
  let y = drawPatientBlock(doc, patient, now, periodStr);

  // ── SEZIONE 1: TERAPIA FARMACOLOGICA ──────────────────────────────────────
  y = sectionHeading(doc, y, 'Sezione 1 — Terapia Farmacologica in Corso');

  if (patientMeds.length > 0) {
    const therapyRows = patientMeds.map(m => {
      const freq = m.frequency === 'daily' ? 'Giornaliera'
        : m.frequency === 'weekly' ? 'Settimanale'
        : 'Personalizzata';
      const days = m.days?.length ? m.days.join(', ') : 'Ogni giorno';
      const stock = m.totalDoses > 0
        ? `${m.remainingDoses}/${m.totalDoses} dosi`
        : '—';
      return [
        m.name,
        m.dosage,
        freq + (m.days?.length ? `\n(${days})` : ''),
        m.times.join('\n'),
        m.instructions || '—',
        stock,
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [['Farmaco', 'Dosaggio', 'Frequenza', 'Orari', 'Note / Istruzioni', 'Scorte']],
      body: therapyRows,
      theme: 'grid',
      margin: { left: MARGIN, right: MARGIN },
      headStyles: {
        fillColor: C.primary,
        textColor: C.white,
        fontSize: 7.5,
        fontStyle: 'bold',
        cellPadding: 2.5,
      },
      bodyStyles: { fontSize: 7, cellPadding: 2, textColor: C.bodyText as any },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 38, fontStyle: 'bold' },
        1: { cellWidth: 22 },
        2: { cellWidth: 28 },
        3: { cellWidth: 20 },
        4: { cellWidth: 50 },
        5: { cellWidth: 24 },
      },
    });
    y = getY(doc) + 6;
  } else {
    doc.setFontSize(8);
    doc.setTextColor(...C.mutedText);
    doc.text('Nessuna terapia attiva registrata.', MARGIN, y + 4);
    y += 10;
  }

  // Archived medications (small note)
  if (archivedMeds.length > 0) {
    y = ensureSpace(doc, y, 10);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...C.mutedText);
    doc.text(
      `Farmaci archiviati (storici): ${archivedMeds.map(m => m.name).join(', ')}`,
      MARGIN, y
    );
    doc.setFont('helvetica', 'normal');
    y += 6;
  }

  // ── SEZIONE 2: ADERENZA TERAPEUTICA ───────────────────────────────────────
  y = ensureSpace(doc, y, 20);
  y = sectionHeading(doc, y, 'Sezione 2 — Aderenza Terapeutica (ultimi 30 giorni)', C.blue);

  if (patientDoses.length > 0) {
    // Per-medication adherence summary
    const adherenceByMed = patientMeds.map(med => {
      const medDoses = patientDoses.filter(d => d.medicationId === med.id);
      const taken = medDoses.filter(d => d.status === DoseStatus.TAKEN).length;
      const missed = medDoses.filter(d => d.status === DoseStatus.MISSED).length;
      const total = medDoses.length;
      const pct = total > 0 ? Math.round((taken / total) * 100) : 100;
      return {
        name: med.name,
        taken, missed,
        scheduled: medDoses.filter(d => d.status === DoseStatus.SCHEDULED).length,
        total, pct,
      };
    });

    const adhRows = adherenceByMed.map(r => [
      r.name,
      r.total.toString(),
      r.taken.toString(),
      r.missed.toString(),
      r.scheduled.toString(),
      `${r.pct}%`,
    ]);

    autoTable(doc, {
      startY: y,
      head: [['Farmaco', 'Totale Dosi', 'Assunte ✓', 'Saltate ✗', 'Pianificate', 'Aderenza %']],
      body: adhRows,
      theme: 'grid',
      margin: { left: MARGIN, right: MARGIN },
      headStyles: { fillColor: C.blue, textColor: C.white, fontSize: 7.5, fontStyle: 'bold', cellPadding: 2.5 },
      bodyStyles: { fontSize: 7.5, cellPadding: 2, textColor: C.bodyText as any },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 55 },
        1: { cellWidth: 25, halign: 'center' },
        2: { cellWidth: 25, halign: 'center' },
        3: { cellWidth: 25, halign: 'center' },
        4: { cellWidth: 25, halign: 'center' },
        5: { cellWidth: 27, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (hookData: any) => {
        if (hookData.column.index === 5 && hookData.section === 'body') {
          const pct = parseInt(hookData.cell.text[0]);
          if (pct >= 80) hookData.cell.styles.textColor = C.green;
          else if (pct >= 60) hookData.cell.styles.textColor = C.amber;
          else hookData.cell.styles.textColor = C.red;
        }
      },
    });
    y = getY(doc) + 4;

    // Daily adherence calendar (last 14 days compactly)
    y = ensureSpace(doc, y, 30);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.bodyText);
    doc.text('Dettaglio giornaliero — Ultimi 14 giorni', MARGIN, y);
    y += 5;

    const last14 = eachDayOfInterval({ start: subDays(now, 13), end: now });
    const calCols = last14.map(d => format(d, 'dd/MM'));
    const calBody = patientMeds.map(med => {
      const row: string[] = [med.name];
      for (const day of last14) {
        const ds = format(day, 'yyyy-MM-dd');
        const dayDoses = patientDoses.filter(d => d.medicationId === med.id && d.date === ds);
        if (dayDoses.length === 0) { row.push('—'); continue; }
        const taken = dayDoses.filter(d => d.status === DoseStatus.TAKEN).length;
        const total = dayDoses.length;
        row.push(`${taken}/${total}`);
      }
      return row;
    });

    if (calBody.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['Farmaco', ...calCols]],
        body: calBody,
        theme: 'plain',
        margin: { left: MARGIN, right: MARGIN },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: C.mutedText as any,
          fontSize: 6,
          fontStyle: 'bold',
          cellPadding: 1.5,
          halign: 'center',
        },
        bodyStyles: { fontSize: 6.5, cellPadding: 1.5, textColor: C.bodyText as any },
        columnStyles: {
          0: { cellWidth: 38, fontStyle: 'bold' },
          ...Object.fromEntries(
            Array.from({ length: 14 }, (_, i) => [i + 1, { cellWidth: (CONTENT_W - 38) / 14, halign: 'center' as const }])
          ),
        },
        didParseCell: (hookData: any) => {
          if (hookData.section === 'body' && hookData.column.index > 0) {
            const txt = hookData.cell.text[0];
            if (txt === '—') hookData.cell.styles.textColor = C.mutedText;
            else if (txt.startsWith('0/')) hookData.cell.styles.textColor = C.red;
            else {
              const [t, total] = txt.split('/').map(Number);
              if (t === total) hookData.cell.styles.textColor = C.green;
              else hookData.cell.styles.textColor = C.amber;
            }
          }
        },
      });
      y = getY(doc) + 6;
    }
  } else {
    doc.setFontSize(8);
    doc.setTextColor(...C.mutedText);
    doc.text('Nessuna dose registrata nel periodo selezionato.', MARGIN, y + 4);
    y += 10;
  }

  // ── SEZIONE 3: PARAMETRI VITALI ───────────────────────────────────────────
  y = ensureSpace(doc, y, 20);
  y = sectionHeading(doc, y, 'Sezione 3 — Parametri Vitali', [99, 102, 241]);

  const vitalConfig = [
    {
      type: VitalType.PRESSURE,
      label: 'Pressione Arteriosa',
      unit: 'mmHg (SIS/DIA)',
      ref: 'Ottimale: <120/<80  |  Normale: <130/<80  |  Alto-normale: 130-139/85-89',
    },
    {
      type: VitalType.GLUCOSE,
      label: 'Glicemia',
      unit: 'mg/dL',
      ref: 'Normale (digiuno): 70–100  |  Pre-diabete: 101–125  |  Iperglicemia: ≥126',
    },
    {
      type: VitalType.WEIGHT,
      label: 'Peso Corporeo',
      unit: 'kg',
      ref: 'Registrare insieme alla statura per il calcolo dell\'IMC.',
    },
    {
      type: VitalType.TEMP,
      label: 'Temperatura Corporea',
      unit: '°C',
      ref: 'Normale: 36.1–37.2°C  |  Subfebbre: 37.3–37.5°C  |  Febbre: >37.5°C',
    },
  ];

  for (const vc of vitalConfig) {
    const typeRecords = patientVitals
      .filter(v => v.type === vc.type)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 30); // last 30 readings

    y = ensureSpace(doc, y, 20);

    // Sub-heading
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor([99, 102, 241] as any);
    doc.text(`▸ ${vc.label} (${vc.unit})`, MARGIN, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...C.mutedText);
    doc.text(`Valori di riferimento: ${vc.ref}`, MARGIN, y + 4.5);
    y += 7;

    if (typeRecords.length === 0) {
      doc.setFontSize(7);
      doc.setTextColor(...C.mutedText);
      doc.text('Nessuna rilevazione disponibile.', MARGIN, y + 3);
      y += 8;
      continue;
    }

    const rows = typeRecords.map(v => {
      const dateStr2 = format(new Date(v.timestamp), 'dd/MM/yyyy');
      const timeStr = format(new Date(v.timestamp), 'HH:mm');

      if (vc.type === VitalType.PRESSURE) {
        const p = parsePressure(v);
        if (!p) return [dateStr2, timeStr, `${v.value}`, '—', '—'];
        const status = pressureStatus(p.sys, p.dia);
        const col = pressureColor(p.sys, p.dia);
        return [dateStr2, timeStr, `${p.sys} / ${p.dia}`, '120 / 80', status, col.join(',')];
      }
      if (vc.type === VitalType.GLUCOSE) {
        const status = glucoseStatus(v.value);
        const col = glucoseColor(v.value);
        return [dateStr2, timeStr, `${v.value} mg/dL`, '70–100', status, col.join(',')];
      }
      if (vc.type === VitalType.WEIGHT) {
        return [dateStr2, timeStr, `${v.value} kg`, '—', '—', C.bodyText.join(',')];
      }
      if (vc.type === VitalType.TEMP) {
        const status = tempStatus(v.value);
        const col = tempColor(v.value);
        return [dateStr2, timeStr, `${v.value} °C`, '36.1–37.2', status, col.join(',')];
      }
      return [dateStr2, timeStr, `${v.value} ${v.unit}`, '—', '—', C.bodyText.join(',')];
    });

    // Latest value summary box
    const latest = typeRecords[0];
    let latestDisplay = '';
    let latestStatus = '';
    let latestColor: [number, number, number] = C.bodyText;

    if (vc.type === VitalType.PRESSURE) {
      const p = parsePressure(latest);
      if (p) {
        latestDisplay = `${p.sys} / ${p.dia} mmHg`;
        latestStatus = pressureStatus(p.sys, p.dia);
        latestColor = pressureColor(p.sys, p.dia);
      }
    } else if (vc.type === VitalType.GLUCOSE) {
      latestDisplay = `${latest.value} mg/dL`;
      latestStatus = glucoseStatus(latest.value);
      latestColor = glucoseColor(latest.value);
    } else if (vc.type === VitalType.WEIGHT) {
      latestDisplay = `${latest.value} kg`;
      latestStatus = '';
      latestColor = C.primary;
    } else {
      latestDisplay = `${latest.value} °C`;
      latestStatus = tempStatus(latest.value);
      latestColor = tempColor(latest.value);
    }

    // Draw summary pill
    const pillX = PAGE_W - MARGIN - 45;
    doc.setFillColor(...latestColor);
    doc.roundedRect(pillX, y - 7, 45, 12, 2, 2, 'F');
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.white);
    doc.text('Ultima: ' + latestDisplay, pillX + 2, y - 1.5);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.text(latestStatus || format(new Date(latest.timestamp), 'dd/MM/yyyy'), pillX + 2, y + 3.5);
    doc.setTextColor(...C.bodyText);

    // History table
    autoTable(doc, {
      startY: y,
      head: [['Data', 'Ora', 'Valore', 'Riferimento', 'Valutazione']],
      body: rows.map(r => r.slice(0, 5)),
      theme: 'grid',
      margin: { left: MARGIN, right: MARGIN + 50 }, // leave room for pill
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: C.mutedText as any,
        fontSize: 7,
        fontStyle: 'bold',
        cellPadding: 2,
      },
      bodyStyles: { fontSize: 7, cellPadding: 2, textColor: C.bodyText as any },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 14 },
        2: { cellWidth: 30, fontStyle: 'bold' },
        3: { cellWidth: 25, textColor: C.mutedText as any },
        4: { cellWidth: 40 },
      },
      didParseCell: (hookData: any) => {
        if (hookData.section === 'body' && hookData.column.index === 4) {
          const colorStr = rows[hookData.row.index]?.[5];
          if (colorStr) {
            const [r2, g2, b2] = colorStr.split(',').map(Number);
            hookData.cell.styles.textColor = [r2, g2, b2];
            hookData.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });
    y = getY(doc) + 5;
  }

  // ── SEZIONE 4: NOTE CLINICHE ──────────────────────────────────────────────
  y = ensureSpace(doc, y, 35);
  y = sectionHeading(doc, y, 'Sezione 4 — Note del Medico (da completare in visita)', C.mutedText);

  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  for (let i = 0; i < 5; i++) {
    doc.line(MARGIN, y + i * 7 + 3, PAGE_W - MARGIN, y + i * 7 + 3);
  }
  y += 40;

  // Disclaimer box
  y = ensureSpace(doc, y, 20);
  doc.setFillColor(254, 252, 232); // amber-50
  doc.setDrawColor(251, 191, 36);  // amber-400
  doc.setLineWidth(0.4);
  doc.rect(MARGIN, y, CONTENT_W, 15, 'FD');
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(146, 64, 14); // amber-800
  doc.text('⚠  AVVISO IMPORTANTE', MARGIN + 3, y + 5);
  doc.setFont('helvetica', 'normal');
  const disclaimerText =
    'Il presente documento è generato automaticamente da PharmaVia sulla base dei dati inseriti dall\'utente o dai ' +
    'suoi caregiver. Non sostituisce in alcun modo la diagnosi, la prescrizione medica o il parere di un professionista sanitario. ' +
    'PharmaVia è uno strumento di supporto all\'aderenza terapeutica, non un dispositivo medico (MDR 2017/745).';
  const splitD = doc.splitTextToSize(disclaimerText, CONTENT_W - 6);
  doc.text(splitD, MARGIN + 3, y + 9.5);

  // ── Re-draw headers/footers on all pages ───────────────────────────────────
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    drawPageHeader(doc, p, pageCount);
    drawPageFooter(doc);
  }

  // Save
  const safeName = (patient.name || 'paziente').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  doc.save(`PharmaVia_Report_${safeName}_${format(now, 'yyyyMMdd')}.pdf`);
};
