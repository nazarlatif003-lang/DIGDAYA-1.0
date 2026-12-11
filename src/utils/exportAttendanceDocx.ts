import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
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

async function dataUrlToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  if (!dataUrl) return null;
  try {
    return await new Promise<Uint8Array | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxSize = 160;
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
          canvas.toBlob((blob) => {
            if (!blob) {
              resolve(null);
              return;
            }
            blob
              .arrayBuffer()
              .then((buf) => resolve(new Uint8Array(buf)))
              .catch(() => resolve(null));
          }, 'image/png');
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

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const CELL_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
};

export async function exportDailyAttendanceDocx(params: {
  settings: SchoolSettings;
  classRoom: ClassRoom;
  students: Student[];
  session: AttendanceSession;
}): Promise<void> {
  const { settings, classRoom, students, session } = params;

  const logoBytes = await dataUrlToPngBytes(settings.logoDataUrl);

  const contactParts = [
    settings.alamatSekolah,
    settings.teleponSekolah ? `Telp. ${settings.teleponSekolah}` : '',
    settings.emailSekolah ? `Email: ${settings.emailSekolah}` : '',
  ].filter(Boolean);

  // Kop Surat Header
  const kopCenterParagraphs: Paragraph[] = [];
  if (settings.instansi) {
    kopCenterParagraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 30 },
        children: [
          new TextRun({
            text: settings.instansi.toUpperCase(),
            bold: true,
            size: 20,
            font: 'Calibri',
          }),
        ],
      })
    );
  }
  kopCenterParagraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 30 },
      children: [
        new TextRun({
          text: (settings.namaSekolah || 'NAMA SEKOLAH BELUM DIATUR').toUpperCase(),
          bold: true,
          size: 26,
          font: 'Calibri',
        }),
      ],
    })
  );
  if (settings.npsn) {
    kopCenterParagraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 20 },
        children: [
          new TextRun({
            text: `NPSN: ${settings.npsn}`,
            size: 18,
            font: 'Calibri',
          }),
        ],
      })
    );
  }
  if (contactParts.length > 0) {
    kopCenterParagraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: contactParts.join(' · '),
            size: 18,
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  const kopTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 15, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              ...NO_BORDER,
              bottom: { style: BorderStyle.DOUBLE, size: 12, color: '0F172A' },
            },
            children: logoBytes
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new ImageRun({
                        data: logoBytes,
                        transformation: { width: 64, height: 64 },
                        type: 'png',
                      }),
                    ],
                  }),
                ]
              : [new Paragraph({ text: '' })],
          }),
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              ...NO_BORDER,
              bottom: { style: BorderStyle.DOUBLE, size: 12, color: '0F172A' },
            },
            children: kopCenterParagraphs,
          }),
          new TableCell({
            width: { size: 15, type: WidthType.PERCENTAGE },
            borders: {
              ...NO_BORDER,
              bottom: { style: BorderStyle.DOUBLE, size: 12, color: '0F172A' },
            },
            children: [new Paragraph({ text: '' })],
          }),
        ],
      }),
    ],
  });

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

  // Info Sesi Pertemuan (tanda titik dua sejajar vertikal)
  const metaRowsData = [
    {
      leftLabel: 'Kelas',
      leftValue: `${classRoom.nama}${classRoom.tingkat ? ` (${classRoom.tingkat})` : ''}`,
      rightLabel: 'Tanggal',
      rightValue: formattedSessionDate,
    },
    {
      leftLabel: 'Mata Pelajaran',
      leftValue: classRoom.mataPelajaran || settings.mataPelajaran || '-',
      rightLabel: 'Pertemuan Ke-',
      rightValue: session.pertemuanKe || '-',
    },
    {
      leftLabel: 'Tahun Ajaran',
      leftValue: classRoom.tahunAjaran || settings.tahunAjaranAktif || '-',
      rightLabel: 'Materi',
      rightValue: session.materi || '-',
    },
  ];

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: metaRowsData.map(
      (r) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 17, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 20, bottom: 20, left: 0, right: 40 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: r.leftLabel, bold: true, size: 20, font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 2, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 20, bottom: 20, left: 0, right: 40 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: ':', bold: true, size: 20, font: 'Calibri' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 31, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 20, bottom: 20, left: 20, right: 120 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: r.leftValue, size: 20, font: 'Calibri' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 16, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 20, bottom: 20, left: 60, right: 40 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: r.rightLabel, bold: true, size: 20, font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 2, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 20, bottom: 20, left: 0, right: 40 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: ':', bold: true, size: 20, font: 'Calibri' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 32, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 20, bottom: 20, left: 20, right: 0 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: r.rightValue, size: 20, font: 'Calibri' })],
                }),
              ],
            }),
          ],
        })
    ),
  });

  // Ringkasan Hitungan
  const counts: Record<AttendanceStatus, number> = { H: 0, S: 0, I: 0, D: 0, A: 0 };

  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      { text: 'No', width: 6, align: AlignmentType.CENTER },
      { text: 'NIS / NISN', width: 15, align: AlignmentType.LEFT },
      { text: 'Nama Siswa', width: 33, align: AlignmentType.LEFT },
      { text: 'L/P', width: 7, align: AlignmentType.CENTER },
      { text: 'Status Kehadiran', width: 17, align: AlignmentType.CENTER },
      { text: 'Keterangan', width: 22, align: AlignmentType.LEFT },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.width, type: WidthType.PERCENTAGE },
          shading: { fill: 'F1F5F9' },
          borders: CELL_BORDER,
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 80, bottom: 80, left: 100, right: 100 },
          children: [
            new Paragraph({
              alignment: col.align,
              children: [
                new TextRun({
                  text: col.text,
                  bold: true,
                  size: 19,
                  font: 'Calibri',
                }),
              ],
            }),
          ],
        })
    ),
  });

  const dataRows = students.map((st, idx) => {
    const rec = session.records[st.id] || { status: 'H' as AttendanceStatus, note: '' };
    if (counts[rec.status] !== undefined) {
      counts[rec.status] += 1;
    }

    const cells: Array<{ text: string; align: (typeof AlignmentType)[keyof typeof AlignmentType] }> =
      [
        { text: String(idx + 1), align: AlignmentType.CENTER },
        { text: st.nis || '-', align: AlignmentType.LEFT },
        { text: st.nama, align: AlignmentType.LEFT },
        { text: st.jenisKelamin, align: AlignmentType.CENTER },
        { text: STATUS_LABELS[rec.status] || rec.status, align: AlignmentType.CENTER },
        { text: rec.note || '-', align: AlignmentType.LEFT },
      ];

    return new TableRow({
      children: cells.map(
        (c) =>
          new TableCell({
            borders: CELL_BORDER,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 65, bottom: 65, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: c.align,
                children: [
                  new TextRun({
                    text: c.text,
                    size: 19,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          })
      ),
    });
  });

  const attendanceTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  });

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'Mengetahui,', size: 20, font: 'Calibri' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 720 },
                children: [
                  new TextRun({ text: 'Kepala Sekolah', bold: true, size: 20, font: 'Calibri' }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: settings.namaKepalaSekolah || '........................................',
                    bold: true,
                    underline: {},
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `NIP. ${settings.nipKepalaSekolah || '.................................'}`,
                    size: 19,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${settings.kotaCetak ? `${settings.kotaCetak}, ` : ''}${todayFormatted}`,
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 720 },
                children: [
                  new TextRun({
                    text: 'Guru Mata Pelajaran',
                    bold: true,
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: settings.namaGuru || '........................................',
                    bold: true,
                    underline: {},
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `NIP. ${settings.nipGuru || '.................................'}`,
                    size: 19,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 840,
              bottom: 720,
              left: 840,
            },
          },
        },
        children: [
          kopTable,
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 180 },
            children: [
              new TextRun({
                text: 'DAFTAR HADIR HARIAN SISWA',
                bold: true,
                size: 24,
                font: 'Calibri',
              }),
            ],
          }),
          metaTable,
          new Paragraph({ spacing: { after: 120 }, text: '' }),
          attendanceTable,
          new Paragraph({
            spacing: { before: 140, after: 280 },
            children: [
              new TextRun({
                text: `Ringkasan Kehadiran: Hadir (H): ${counts.H}  ·  Sakit (S): ${counts.S}  ·  Ijin (I): ${counts.I}  ·  Dispen (D): ${counts.D}  ·  Alpa (A): ${counts.A}  ·  Total Siswa: ${students.length}`,
                size: 19,
                font: 'Calibri',
                bold: true,
              }),
            ],
          }),
          signatureTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const safeClass = classRoom.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const link = document.createElement('a');
  link.href = url;
  link.download = `Daftar_Hadir_Harian_${safeClass}_${session.date}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
