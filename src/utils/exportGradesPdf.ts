import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Assessment,
  ClassRoom,
  SchoolSettings,
  Student,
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
  doc.text('Guru Mata Pelajaran', rightSigCenter, sigY + 4.5, { align: 'center' });

  const nameY = sigY + 24;
  doc.text(settings.namaKepalaSekolah || '........................................', leftSigCenter, nameY, {
    align: 'center',
  });
  doc.text(settings.namaGuru || '........................................', rightSigCenter, nameY, {
    align: 'center',
  });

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

export async function exportAssessmentGradesPdf(params: {
  settings: SchoolSettings;
  classRoom: ClassRoom;
  students: Student[];
  assessment: Assessment;
}): Promise<void> {
  const { settings, classRoom, students, assessment } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  let cursorY = await renderKopSuratPdf(doc, settings, marginX);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('DAFTAR NILAI SISWA', pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 7;

  const parsedDate = new Date(`${assessment.tanggal}T00:00:00`);
  const formattedDate = Number.isNaN(parsedDate.getTime())
    ? assessment.tanggal
    : new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(parsedDate);

  const metaRows = [
    {
      lLabel: 'Kelas',
      lVal: `${classRoom.nama}${classRoom.tingkat ? ` (${classRoom.tingkat})` : ''}`,
      rLabel: 'Penilaian',
      rVal: `${assessment.judul} (${assessment.kategori})`,
    },
    {
      lLabel: 'Mata Pelajaran',
      lVal: classRoom.mataPelajaran || settings.mataPelajaran || '-',
      rLabel: 'Tanggal',
      rVal: formattedDate,
    },
    {
      lLabel: 'Tahun Ajaran',
      lVal: classRoom.tahunAjaran || settings.tahunAjaranAktif || '-',
      rLabel: 'KKM / KKTP',
      rVal: String(assessment.kkm),
    },
  ];

  doc.setFontSize(9.5);
  const leftLabelX = marginX;
  const leftColonX = marginX + 27;
  const leftValueX = marginX + 30;
  const rightLabelX = marginX + 94;
  const rightColonX = marginX + 118;
  const rightValueX = marginX + 121;

  metaRows.forEach((row) => {
    doc.setFont('helvetica', 'bold');
    doc.text(row.lLabel, leftLabelX, cursorY);
    doc.text(':', leftColonX, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.lVal, leftValueX, cursorY, { maxWidth: 60 });

    doc.setFont('helvetica', 'bold');
    doc.text(row.rLabel, rightLabelX, cursorY);
    doc.text(':', rightColonX, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.rVal, rightValueX, cursorY, { maxWidth: pageWidth - marginX - rightValueX });

    cursorY += 5.2;
  });

  cursorY += 2;

  let filledCount = 0;
  let passCount = 0;
  let remedialCount = 0;
  let totalScore = 0;

  const bodyRows = students.map((st, idx) => {
    const entry = assessment.scores[st.id];
    const hasScore = entry && entry.score !== null && entry.score !== undefined;
    let statusText = 'Belum Dinilai';

    if (hasScore) {
      const val = entry.score as number;
      filledCount += 1;
      totalScore += val;
      if (val >= assessment.kkm) {
        passCount += 1;
        statusText = 'Tuntas';
      } else {
        remedialCount += 1;
        statusText = 'Perlu Remidi';
      }
    }

    return [
      String(idx + 1),
      st.nis || '-',
      st.nama,
      st.jenisKelamin,
      hasScore ? String(entry.score) : '-',
      statusText,
      entry?.note || '-',
    ];
  });

  const avgScore = filledCount > 0 ? (totalScore / filledCount).toFixed(1) : '-';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['No', 'NIS / NISN', 'Nama Siswa', 'L/P', 'Nilai', 'Keterangan', 'Catatan Guru']],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 24 },
      2: { cellWidth: 50 },
      3: { halign: 'center', cellWidth: 10 },
      4: { halign: 'center', cellWidth: 15 },
      5: { halign: 'center', cellWidth: 26 },
      6: { cellWidth: 'auto' },
    },
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;

  let afterTableY = tableEndY + 7;
  if (afterTableY + 46 > pageHeight - 14) {
    doc.addPage();
    afterTableY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `Ringkasan: Total Siswa: ${students.length}  ·  Dinilai: ${filledCount}  ·  Tuntas: ${passCount}  ·  Perlu Remidi: ${remedialCount}  ·  Rata-rata: ${avgScore}`,
    marginX,
    afterTableY
  );

  renderSignaturePdf(doc, settings, marginX, afterTableY + 10);

  const safeClass = classRoom.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeJudul = assessment.judul.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Daftar_Nilai_${safeClass}_${safeJudul}.pdf`);
}

export async function exportClassGradesRecapPdf(params: {
  settings: SchoolSettings;
  classRoom: ClassRoom;
  assessments: Assessment[];
  rows: Array<{
    student: Student;
    cellValues: Array<{ assessmentId: string; score: number | null; kkm: number }>;
    avg: number | null;
  }>;
}): Promise<void> {
  const { settings, classRoom, assessments, rows } = params;

  const isLandscape = true;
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
  doc.text('REKAPITULASI NILAI SISWA', pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 7;

  const metaRows = [
    {
      lLabel: 'Kelas',
      lVal: `${classRoom.nama}${classRoom.tingkat ? ` (${classRoom.tingkat})` : ''}`,
      rLabel: 'Tahun Ajaran',
      rVal: classRoom.tahunAjaran || settings.tahunAjaranAktif || '-',
    },
    {
      lLabel: 'Mata Pelajaran',
      lVal: classRoom.mataPelajaran || settings.mataPelajaran || '-',
      rLabel: 'Jumlah Penilaian',
      rVal: `${assessments.length} komponen nilai`,
    },
  ];

  doc.setFontSize(9.5);
  const leftLabelX = marginX;
  const leftColonX = marginX + 27;
  const leftValueX = marginX + 30;
  const rightLabelX = isLandscape ? marginX + 140 : marginX + 94;
  const rightColonX = rightLabelX + 28;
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

  const headRow1 = [
    { content: 'No', rowSpan: 2, styles: { halign: 'center' as const, valign: 'middle' as const } },
    {
      content: 'NIS / NISN',
      rowSpan: 2,
      styles: { halign: 'center' as const, valign: 'middle' as const },
    },
    {
      content: 'Nama Siswa',
      rowSpan: 2,
      styles: { halign: 'center' as const, valign: 'middle' as const },
    },
    {
      content: 'PENILAIAN',
      colSpan: assessments.length,
      styles: { halign: 'center' as const, valign: 'middle' as const },
    },
    {
      content: 'Rata-rata',
      rowSpan: 2,
      styles: { halign: 'center' as const, valign: 'middle' as const },
    },
  ];

  const headRow2 = assessments.map((_, idx) => ({
    content: String(idx + 1),
    styles: { halign: 'center' as const, valign: 'middle' as const },
  }));

  const bodyRows = rows.map((row, idx) => [
    String(idx + 1),
    row.student.nis || '-',
    row.student.nama,
    ...row.cellValues.map((c) => (c.score !== null ? String(c.score) : '-')),
    row.avg !== null ? String(row.avg) : '-',
  ]);

  const assessmentColWidth = Math.min(18, Math.max(9, Math.floor(150 / Math.max(assessments.length, 1))));

  const columnStyles: Record<
    number,
    { halign?: 'left' | 'center' | 'right'; cellWidth?: number | 'auto' }
  > = {
    0: { halign: 'center', cellWidth: 10 },
    1: { cellWidth: 24 },
    2: { halign: 'left', cellWidth: 'auto' },
  };
  assessments.forEach((_, idx) => {
    columnStyles[3 + idx] = { halign: 'center', cellWidth: assessmentColWidth };
  });
  columnStyles[3 + assessments.length] = { halign: 'right', cellWidth: 20 };

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [headRow1, headRow2],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: assessments.length > 7 ? 7.5 : 8.5,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'body') {
        const colIdx = data.column.index;
        if (colIdx >= 3 && colIdx < 3 + assessments.length) {
          const rowData = rows[data.row.index];
          const cell = rowData?.cellValues[colIdx - 3];
          if (cell && cell.score !== null && cell.score < cell.kkm) {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (colIdx === 3 + assessments.length) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;

  let cursorAfterTable = tableEndY + 7;
  if (cursorAfterTable + 10 > pageHeight - 14) {
    doc.addPage();
    cursorAfterTable = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Keterangan:', marginX, cursorAfterTable);
  cursorAfterTable += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  assessments.forEach((asmt, idx) => {
    const legendText = `Penilaian ${idx + 1} : ${asmt.judul} (KKM ${asmt.kkm})`;
    const wrapped = doc.splitTextToSize(legendText, pageWidth - marginX * 2) as string[];
    if (cursorAfterTable + wrapped.length * 4.2 > pageHeight - 14) {
      doc.addPage();
      cursorAfterTable = 20;
    }
    doc.text(wrapped, marginX, cursorAfterTable);
    cursorAfterTable += wrapped.length * 4.2;
  });

  let sigStartY = cursorAfterTable + 8;
  if (sigStartY + 38 > pageHeight - 12) {
    doc.addPage();
    sigStartY = 20;
  }

  renderSignaturePdf(doc, settings, marginX, sigStartY);

  const safeClass = classRoom.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Rekap_Nilai_${safeClass}.pdf`);
}
