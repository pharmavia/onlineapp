
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { it } from 'date-fns/locale/it';
import { VitalRecord, Medication, Dose, UserProfile, VitalType, DoseStatus } from '../types';

interface ReportData {
  patient: UserProfile;
  vitals: VitalRecord[];
  medications: Medication[];
  doses: Dose[];
}

export const generateHealthReport = async (data: ReportData) => {
  const { patient, vitals, medications, doses } = data;
  const doc = new jsPDF();

  const now = new Date();
  const dateStr = format(now, 'dd MMMM yyyy, HH:mm', { locale: it });

  // Header
  doc.setFontSize(22);
  doc.setTextColor(16, 185, 129); // Emerald 500
  doc.text('PHARMAVIA - REPORT SALUTE', 14, 22);
  
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Generato il: ${dateStr}`, 14, 30);

  // Patient Info
  doc.setFontSize(14);
  doc.setTextColor(0);
  doc.text('Informazioni Paziente', 14, 45);
  
  autoTable(doc, {
    startY: 50,
    head: [['Campo', 'Dettaglio']],
    body: [
      ['Nome', patient.name],
      ['Email', patient.email],
      ['Codice Fiscale', patient.taxCode || 'N/D'],
      ['Telefono', patient.phone || 'N/D'],
      ['Codice Paziente', patient.patientCode || 'N/D'],
    ],
    theme: 'striped',
    headStyles: { fillColor: [16, 185, 129] },
  });

  // Medication Adherence Summary
  let currentY = (doc as any).lastAutoTable.finalY + 15;
  doc.setFontSize(14);
  doc.text('Riepilogo Aderenza Terapeutica (Ultimi 7 giorni)', 14, currentY);
  
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return format(d, 'yyyy-MM-dd');
  }).reverse();

  const adherenceRows = last7Days.map(dateStr => {
    const dayDoses = doses.filter(d => d.patientId === patient.id && d.date === dateStr);
    const taken = dayDoses.filter(d => d.status === DoseStatus.TAKEN).length;
    const total = dayDoses.length;
    const percentage = total > 0 ? Math.round((taken / total) * 100) : 100;
    return [format(new Date(dateStr), 'dd/MM/yyyy'), `${taken}/${total}`, `${percentage}%`];
  });

  autoTable(doc, {
    startY: currentY + 5,
    head: [['Data', 'Dosi Assunte', 'Percentuale']],
    body: adherenceRows,
    theme: 'grid',
    headStyles: { fillColor: [59, 130, 246] }, // Blue 500
  });

  // Current Therapy
  currentY = (doc as any).lastAutoTable.finalY + 15;
  if (currentY > 250) { doc.addPage(); currentY = 20; }
  doc.setFontSize(14);
  doc.text('Terapia Attuale', 14, currentY);

  const therapyRows = medications
    .filter(m => m.patientId === patient.id && !m.isArchived)
    .map(m => [m.name, m.dosage, m.frequency, m.times.join(', ')]);

  autoTable(doc, {
    startY: currentY + 5,
    head: [['Farmaco', 'Dosaggio', 'Frequenza', 'Orari']],
    body: therapyRows,
    theme: 'striped',
    headStyles: { fillColor: [99, 102, 241] }, // Indigo 500
  });

  // Vital Signs
  currentY = (doc as any).lastAutoTable.finalY + 15;
  if (currentY > 230) { doc.addPage(); currentY = 20; }
  doc.setFontSize(14);
  doc.text('Ultime Rilevazioni Parametri Vitali', 14, currentY);

  const vitalTypes = [VitalType.PRESSURE, VitalType.GLUCOSE, VitalType.WEIGHT, VitalType.TEMP];
  const vitalRows = vitalTypes.map(type => {
    const latest = vitals
      .filter(v => v.type === type && v.patientId === patient.id)
      .sort((a, b) => b.timestamp - a.timestamp)[0];
    
    return [
      type.toUpperCase(),
      latest ? `${latest.value} ${latest.unit}` : 'N/D',
      latest ? format(latest.timestamp, 'dd/MM/yyyy HH:mm') : '-'
    ];
  });

  autoTable(doc, {
    startY: currentY + 5,
    head: [['Parametro', 'Valore', 'Data Rilevazione']],
    body: vitalRows,
    theme: 'grid',
    headStyles: { fillColor: [244, 63, 94] }, // Rose 500
  });

  // Disclaimer
  currentY = (doc as any).lastAutoTable.finalY + 20;
  if (currentY > 260) { doc.addPage(); currentY = 20; }
  doc.setFontSize(8);
  doc.setTextColor(100);
  const disclaimer = "DISCLAIMER: Questo report è generato automaticamente dall'applicazione Pharmavia sulla base dei dati inseriti dall'utente o dai suoi caregiver. Non sostituisce in alcun modo il parere di un medico professionista. In caso di emergenza, contattare immediatamente i servizi di soccorso.";
  const splitDisclaimer = doc.splitTextToSize(disclaimer, 180);
  doc.text(splitDisclaimer, 14, currentY);

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(`Pagina ${i} di ${pageCount} - Pharmavia Health Report`, 105, 285, { align: 'center' });
  }

  doc.save(`Report_Salute_${patient.name.replace(/\s+/g, '_')}_${format(now, 'yyyyMMdd')}.pdf`);
};
