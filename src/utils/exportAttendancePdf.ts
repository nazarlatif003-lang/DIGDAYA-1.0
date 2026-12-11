import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AttendanceSession,
  AttendanceStatus,
  ClassRoom,
  SchoolSettings,
  Student,
} from '../types/digdaya';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  H: 'H (Hadir)',
  S: 'S (Sakit)',
  I: 'I (Ijin)',
  D: 'D (Dispen)',
  A: 'A (Alpa)',
};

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

export async function exportDailyAttendancePdf(params: {
  settings: SchoolSettings;
  classRoom: ClassRoom;
  students: Student[];
  session: AttendanceSession;
}): Promise<void> {
  const { settings, classRoom, students, session } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  let cursorY = 14;

  // Logo Sekolah jika tersedia
  const logoPng = await dataUrlToPngDataUrl(settings.logoDataUrl);
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', marginX, cursorY, 18, 18);
  }

  // Kop Surat Teks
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

  cursorY = lineY + 8;

  // Judul Dokumen
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('DAFTAR HADIR HARIAN SISWA', centerX, cursorY, { align: 'center' });
  cursorY += 7;

  // Format Tanggal Indonesia
  const parsedDate = new Date(`${session.date}T00:00:00`);
  const formattedSessionDate = Number.isNaN(parsedDate.getTime())
    ? session.date
    : new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(parsedDate);

  // Info Sesi Pertemuan (Tanda titik dua sejajar lurus)
  const metaRows = [
    {
      lLabel: 'Kelas',
      lVal: `${classRoom.nama}${classRoom.tingkat ? ` (${classRoom.tingkat})` : ''}`,
      rLabel: 'Tanggal',
      rVal: formattedSessionDate,
    },
    {
      lLabel: 'Mata Pelajaran',
      lVal: classRoom.mataPelajaran || settings.mataPelajaran || '-',
      rLabel: 'Pertemuan Ke-',
      rVal: session.pertemuanKe || '-',
    },
    {
      lLabel: 'Tahun Ajaran',
      lVal: classRoom.tahunAjaran || settings.tahunAjaranAktif || '-',
      rLabel: 'Materi',
      rVal: session.materi || '-',
    },
  ];

  doc.setFontSize(9.5);
  const leftLabelX = marginX;
  const leftColonX = marginX + 27;
  const leftValueX = marginX + 30;
  const rightLabelX = marginX + 94;
  const rightColonX = marginX + 120;
  const rightValueX = marginX + 123;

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

  // Hitung ringkasan & siapkan baris tabel
  const counts: Record<AttendanceStatus, number> = { H: 0, S: 0, I: 0, D: 0, A: 0 };
  const bodyRows = students.map((st, idx) => {
    const rec = session.records[st.id] || { status: 'H' as AttendanceStatus, note: '' };
    if (counts[rec.status] !== undefined) {
      counts[rec.status] += 1;
    }
    return [
      String(idx + 1),
      st.nis || '-',
      st.nama,
      st.jenisKelamin,
      STATUS_LABELS[rec.status] || rec.status,
      rec.note || '-',
    ];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['No', 'NIS / NISN', 'Nama Siswa', 'L/P', 'Status Kehadiran', 'Keterangan']],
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
      halign: 'left',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 26 },
      2: { cellWidth: 54 },
      3: { halign: 'center', cellWidth: 11 },
      4: { halign: 'center', cellWidth: 32 },
      5: { cellWidth: 'auto' },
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
    `Ringkasan Kehadiran: Hadir (H): ${counts.H}  ·  Sakit (S): ${counts.S}  ·  Ijin (I): ${counts.I}  ·  Dispen (D): ${counts.D}  ·  Alpa (A): ${counts.A}  ·  Total Siswa: ${students.length}`,
    marginX,
    afterTableY
  );

  // Blok Tanda Tangan
  const sigY = afterTableY + 10;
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
  const kepalaName = settings.namaKepalaSekolah || '........................................';
  const guruName = settings.namaGuru || '........................................';

  doc.text(kepalaName, leftSigCenter, nameY, { align: 'center' });
  doc.text(guruName, rightSigCenter, nameY, { align: 'center' });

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

  const safeClass = classRoom.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Daftar_Hadir_Harian_${safeClass}_${session.date}.pdf`);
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

export async function exportAttendanceRecapPdf(params: {
  settings: SchoolSettings;
  classRoom: ClassRoom;
  sessions: AttendanceSession[];
  rows: Array<{
    student: Student;
    counts: Record<AttendanceStatus, number>;
    totalPertemuan: number;
    pctHadir: number;
  }>;
}): Promise<void> {
  const { settings, classRoom, sessions, rows } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 15;
  let cursorY = await renderKopSuratPdf(doc, settings, marginX);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('REKAPITULASI ABSENSI SISWA', pageWidth / 2, cursorY, { align: 'center' });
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
      rLabel: 'Total Pertemuan',
      rVal: `${sessions.length} pertemuan`,
    },
  ];

  doc.setFontSize(9.5);
  const leftLabelX = marginX;
  const leftColonX = marginX + 27;
  const leftValueX = marginX + 30;
  const rightLabelX = marginX + 96;
  const rightColonX = marginX + 124;
  const rightValueX = marginX + 127;

  metaRows.forEach((row) => {
    doc.setFont('helvetica', 'bold');
    doc.text(row.lLabel, leftLabelX, cursorY);
    doc.text(':', leftColonX, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.lVal, leftValueX, cursorY, { maxWidth: 62 });

    doc.setFont('helvetica', 'bold');
    doc.text(row.rLabel, rightLabelX, cursorY);
    doc.text(':', rightColonX, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(row.rVal, rightValueX, cursorY, { maxWidth: pageWidth - marginX - rightValueX });

    cursorY += 5.2;
  });

  cursorY += 2;

  const bodyRows = rows.map((row, idx) => [
    String(idx + 1),
    row.student.nis || '-',
    row.student.nama,
    row.student.jenisKelamin,
    String(row.counts.H),
    String(row.counts.S),
    String(row.counts.I),
    String(row.counts.D),
    String(row.counts.A),
    `${row.pctHadir}%`,
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['No', 'NIS / NISN', 'Nama Siswa', 'L/P', 'H', 'S', 'I', 'D', 'A', '% Hadir']],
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
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 25 },
      2: { halign: 'left', cellWidth: 'auto' },
      3: { halign: 'center', cellWidth: 10 },
      4: { halign: 'center', cellWidth: 11 },
      5: { halign: 'center', cellWidth: 11 },
      6: { halign: 'center', cellWidth: 11 },
      7: { halign: 'center', cellWidth: 11 },
      8: { halign: 'center', cellWidth: 11 },
      9: { halign: 'right', cellWidth: 18 },
    },
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;

  renderSignaturePdf(doc, settings, marginX, tableEndY + 12);

  const safeClass = classRoom.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Rekap_Absensi_${safeClass}.pdf`);
}

export async function exportTeachingJournalPdf(params: {
  settings: SchoolSettings;
  classRoom: ClassRoom;
  sessions: AttendanceSession[];
}): Promise<void> {
  const { settings, classRoom, sessions } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 15;
  let cursorY = await renderKopSuratPdf(doc, settings, marginX);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('JURNAL MENGAJAR GURU MATA PELAJARAN', pageWidth / 2, cursorY, { align: 'center' });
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
      rLabel: 'Jumlah Pertemuan',
      rVal: `${sessions.length} pertemuan`,
    },
  ];

  doc.setFontSize(9.5);
  const leftLabelX = marginX;
  const leftColonX = marginX + 27;
  const leftValueX = marginX + 30;
  const rightLabelX = marginX + 94;
  const rightColonX = marginX + 125;
  const rightValueX = marginX + 128;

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

  const chronologicalSessions = [...sessions].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );

  const bodyRows = chronologicalSessions.map((ses, idx) => {
    const counts = { H: 0, S: 0, I: 0, D: 0, A: 0 };
    Object.values(ses.records).forEach((r) => {
      if (counts[r.status] !== undefined) counts[r.status] += 1;
    });

    const parsedDate = new Date(`${ses.date}T00:00:00`);
    const dateDisplay = Number.isNaN(parsedDate.getTime())
      ? ses.date
      : new Intl.DateTimeFormat('id-ID', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(parsedDate);

    return [
      String(idx + 1),
      dateDisplay,
      ses.pertemuanKe ? `Ke-${ses.pertemuanKe}` : '-',
      ses.materi || '-',
      `H:${counts.H}  S:${counts.S}  I:${counts.I}  D:${counts.D}  A:${counts.A}`,
    ];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Hari / Tanggal', 'Pertemuan', 'Materi / Catatan Pembelajaran', 'Kehadiran Siswa']],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.4,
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
      1: { cellWidth: 34 },
      2: { halign: 'center', cellWidth: 22 },
      3: { cellWidth: 'auto' },
      4: { halign: 'center', cellWidth: 44 },
    },
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;

  renderSignaturePdf(doc, settings, marginX, tableEndY + 12);

  const safeClass = classRoom.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Jurnal_Mengajar_${safeClass}.pdf`);
}

