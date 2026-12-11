import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  GuruWaliLog,
  MenteeStudent,
  SchoolSettings,
} from '../types/digdaya';

async function dataUrlToPngDataUrl(dataUrl: string): Promise<string | null> {
  if (!dataUrl) return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxSize = 200;
          const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

async function renderKopSuratPdf(
  doc: jsPDF,
  settings: SchoolSettings,
  marginX: number
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const cursorY = 14;

  const logoPng = await dataUrlToPngDataUrl(settings.logoDataUrl);
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', marginX, cursorY, 18, 18);
  }

  const centerX = pageWidth / 2;
  let headerY = cursorY + 4;

  if (settings.instansi) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(settings.instansi.toUpperCase(), centerX, headerY, { align: 'center' });
    headerY += 4.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    (settings.namaSekolah || 'NAMA SEKOLAH BELUM DIATUR').toUpperCase(),
    centerX,
    headerY,
    { align: 'center' }
  );
  headerY += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  if (settings.npsn) {
    doc.text(`NPSN: ${settings.npsn}`, centerX, headerY, { align: 'center' });
    headerY += 4;
  }

  const contactParts = [
    settings.alamatSekolah,
    settings.teleponSekolah ? `Telp. ${settings.teleponSekolah}` : '',
    settings.emailSekolah ? `Email: ${settings.emailSekolah}` : '',
  ].filter(Boolean);

  if (contactParts.length > 0) {
    const contactLine = doc.splitTextToSize(contactParts.join(' · '), pageWidth - 70);
    doc.text(contactLine, centerX, headerY, { align: 'center' });
    headerY += contactLine.length * 3.8;
  }

  const lineY = Math.max(cursorY + 20, headerY + 2);
  doc.setLineWidth(0.7);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.25);
  doc.line(marginX, lineY + 1, pageWidth - marginX, lineY + 1);

  return lineY + 8;
}

function renderSignaturePdf(
  doc: jsPDF,
  settings: SchoolSettings,
  marginX: number,
  startY: number
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let sigY = startY;

  if (sigY + 38 > pageHeight - 12) {
    doc.addPage();
    sigY = 20;
  }

  const leftSigCenter = marginX + 42;
  const rightSigCenter = pageWidth - marginX - 42;

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Mengetahui,', leftSigCenter, sigY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Kepala Sekolah', leftSigCenter, sigY + 4.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.text(
    `${settings.kotaCetak ? `${settings.kotaCetak}, ` : ''}${todayFormatted}`,
    rightSigCenter,
    sigY,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.text('Guru Wali', rightSigCenter, sigY + 4.5, { align: 'center' });

  const nameY = sigY + 24;
  doc.text(
    settings.namaKepalaSekolah || '........................................',
    leftSigCenter,
    nameY,
    { align: 'center' }
  );
  doc.text(
    settings.namaGuru || '........................................',
    rightSigCenter,
    nameY,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `NIP. ${settings.nipKepalaSekolah || '.................................'}`,
    leftSigCenter,
    nameY + 4.5,
    { align: 'center' }
  );
  doc.text(
    `NIP. ${settings.nipGuru || '.................................'}`,
    rightSigCenter,
    nameY + 4.5,
    { align: 'center' }
  );
}

export async function exportGuruWaliReportPdf(params: {
  settings: SchoolSettings;
  logs: GuruWaliLog[];
  mentees: MenteeStudent[];
  selectedMentee: MenteeStudent | null;
  filterStatusLabel: string;
}): Promise<void> {
  const { settings, logs, mentees, selectedMentee, filterStatusLabel } = params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  let cursorY = await renderKopSuratPdf(doc, settings, marginX);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('LAPORAN PEMBINAAN & PROBLEM SOLVING GURU WALI', pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 7;

  const metaRows = [
    {
      lLabel: 'Siswa Binaan',
      lVal: selectedMentee
        ? `${selectedMentee.nama} (${selectedMentee.kelasLabel})`
        : `Semua Siswa Binaan (${mentees.length} siswa)`,
      rLabel: 'Tahun Ajaran',
      rVal: settings.tahunAjaranAktif || '-',
    },
    {
      lLabel: 'Guru Wali',
      lVal: settings.namaGuru || '-',
      rLabel: 'Status / Catatan',
      rVal: `${filterStatusLabel} (${logs.length} catatan)`,
    },
  ];

  doc.setFontSize(9.5);
  const leftLabelX = marginX;
  const leftColonX = marginX + 27;
  const leftValueX = marginX + 30;
  const rightLabelX = marginX + 140;
  const rightColonX = rightLabelX + 31;
  const rightValueX = rightColonX + 3;

  metaRows.forEach((row) => {
    doc.setFont('helvetica', 'bold');
    doc.text(row.lLabel, leftLabelX, cursorY);
    doc.text(':', leftColonX, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.lVal, leftValueX, cursorY, { maxWidth: rightLabelX - leftValueX - 6 });

    doc.setFont('helvetica', 'bold');
    doc.text(row.rLabel, rightLabelX, cursorY);
    doc.text(':', rightColonX, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.rVal, rightValueX, cursorY, { maxWidth: pageWidth - marginX - rightValueX });

    cursorY += 5.2;
  });

  cursorY += 2;

  const menteeMap = new Map<string, MenteeStudent>();
  mentees.forEach((m) => menteeMap.set(m.id, m));

  const bodyRows = logs.map((log, idx) => {
    const mentee = menteeMap.get(log.menteeId);
    const menteeLabel = mentee
      ? mentee.kelasLabel
        ? `${mentee.nama}\n(${mentee.kelasLabel})`
        : mentee.nama
      : 'Terhapus';
    const langkahText = log.hasil
      ? `${log.langkahPembinaan}\nHasil: ${log.hasil}`
      : log.langkahPembinaan;

    return [
      String(idx + 1),
      log.tanggal,
      menteeLabel,
      log.jenis,
      log.topik,
      langkahText,
      log.status,
    ];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Tanggal',
        'Siswa Binaan',
        'Kategori',
        'Topik / Kondisi',
        'Langkah & Hasil',
        'Status',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.3,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 23 },
      2: { cellWidth: 42 },
      3: { halign: 'center', cellWidth: 34 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 'auto' },
      6: { halign: 'center', cellWidth: 20 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6) {
        const val = String(data.cell.raw || '');
        if (val === 'Selesai') {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fontStyle = 'bold';
        } else {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;

  const pantauCount = logs.filter((l) => l.status === 'Pantau').length;
  const selesaiCount = logs.filter((l) => l.status === 'Selesai').length;

  let afterTableY = tableEndY + 7;
  if (afterTableY + 46 > pageHeight - 14) {
    doc.addPage();
    afterTableY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `Ringkasan: Total Catatan: ${logs.length}  ·  Dalam Pemantauan: ${pantauCount}  ·  Selesai: ${selesaiCount}`,
    marginX,
    afterTableY
  );

  renderSignaturePdf(doc, settings, marginX, afterTableY + 10);

  const safeTarget = selectedMentee
    ? selectedMentee.nama.replace(/[^a-zA-Z0-9_-]+/g, '_')
    : 'Semua_Siswa_Binaan';
  doc.save(`Laporan_Guru_Wali_${safeTarget}.pdf`);
}
