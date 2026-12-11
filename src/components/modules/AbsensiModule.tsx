import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ClipboardCheck,
  Download,
  FileText,
  Pencil,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  DigdayaDatabase,
} from '../../types/digdaya';
import { exportDailyAttendanceDocx } from '../../utils/exportAttendanceDocx';
import {
  exportAttendanceRecapPdf,
  exportDailyAttendancePdf,
  exportTeachingJournalPdf,
} from '../../utils/exportAttendancePdf';
import { generateId } from '../../utils/storage';
import { useActionModal } from '../ActionModalProvider';
import { PrintReportHeader, PrintSignatureFooter } from '../PrintReportLayout';

interface AbsensiModuleProps {
  db: DigdayaDatabase;
  onUpdateDb: (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => Promise<void>;
}

const STATUS_OPTIONS: Array<{
  code: AttendanceStatus;
  label: string;
  activeClass: string;
}> = [
  { code: 'H', label: 'Hadir', activeClass: 'bg-emerald-700 text-white border-emerald-700' },
  { code: 'S', label: 'Sakit', activeClass: 'bg-amber-600 text-white border-amber-600' },
  { code: 'I', label: 'Ijin', activeClass: 'bg-amber-700 text-white border-amber-700' },
  { code: 'D', label: 'Dispen', activeClass: 'bg-blue-700 text-white border-blue-700' },
  { code: 'A', label: 'Alpa', activeClass: 'bg-red-700 text-white border-red-700' },
];

export function AbsensiModule({ db, onUpdateDb }: AbsensiModuleProps) {
  const { confirmAndExecute, showValidationAlert } = useActionModal();
  const [activeTab, setActiveTab] = useState<'input' | 'rekap'>('input');
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [pertemuanKe, setPertemuanKe] = useState('');
  const [materi, setMateri] = useState('');
  const [draftRecords, setDraftRecords] = useState<Record<string, AttendanceRecord>>({});
  const [downloadTargetSession, setDownloadTargetSession] =
    useState<AttendanceSession | null>(null);
  const [rekapPrintModalOpen, setRekapPrintModalOpen] = useState(false);

  const activeClassId = useMemo(() => {
    if (db.classes.some((c) => c.id === selectedClassId)) return selectedClassId;
    return db.classes[0]?.id || '';
  }, [db.classes, selectedClassId]);

  const activeClass = useMemo(
    () => db.classes.find((c) => c.id === activeClassId) || null,
    [db.classes, activeClassId]
  );

  const classStudents = useMemo(
    () =>
      db.students
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => a.orderIndex - b.orderIndex || a.nama.localeCompare(b.nama, 'id')),
    [db.students, activeClassId]
  );

  const classSessions = useMemo(
    () =>
      db.attendanceSessions
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [db.attendanceSessions, activeClassId]
  );

  // Sinkronkan draft saat memilih kelas / tanggal / sesi yang diedit
  useEffect(() => {
    if (!activeClassId) {
      setDraftRecords({});
      setEditingSessionId(null);
      return;
    }

    const matchingSession = editingSessionId
      ? db.attendanceSessions.find((s) => s.id === editingSessionId)
      : db.attendanceSessions.find(
          (s) => s.classId === activeClassId && s.date === selectedDate
        );

    if (matchingSession) {
      setEditingSessionId(matchingSession.id);
      setPertemuanKe(matchingSession.pertemuanKe);
      setMateri(matchingSession.materi);
      const next: Record<string, AttendanceRecord> = {};
      classStudents.forEach((st) => {
        next[st.id] = matchingSession.records[st.id] || { status: 'H', note: '' };
      });
      setDraftRecords(next);
    } else {
      setEditingSessionId(null);
      setPertemuanKe('');
      setMateri('');
      const next: Record<string, AttendanceRecord> = {};
      classStudents.forEach((st) => {
        next[st.id] = { status: 'H', note: '' };
      });
      setDraftRecords(next);
    }
  }, [activeClassId, selectedDate, editingSessionId, db.attendanceSessions, classStudents]);

  const summaryCounts = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = { H: 0, S: 0, I: 0, D: 0, A: 0 };
    classStudents.forEach((st) => {
      const status = draftRecords[st.id]?.status || 'H';
      counts[status] += 1;
    });
    return counts;
  }, [classStudents, draftRecords]);

  // Rekapitulasi total per siswa
  const studentSummaryRows = useMemo(() => {
    return classStudents.map((st) => {
      const counts: Record<AttendanceStatus, number> = { H: 0, S: 0, I: 0, D: 0, A: 0 };
      classSessions.forEach((session) => {
        const stRecord = session.records[st.id];
        if (stRecord && counts[stRecord.status] !== undefined) {
          counts[stRecord.status] += 1;
        }
      });
      const totalPertemuan = counts.H + counts.S + counts.I + counts.D + counts.A;
      const pctHadir =
        totalPertemuan > 0 ? Math.round(((counts.H + counts.D) / totalPertemuan) * 100) : 0;
      return {
        student: st,
        counts,
        totalPertemuan,
        pctHadir,
      };
    });
  }, [classStudents, classSessions]);

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setDraftRecords((prev) => ({
      ...prev,
      [studentId]: {
        status,
        note: prev[studentId]?.note || '',
      },
    }));
  };

  const setStudentNote = (studentId: string, note: string) => {
    setDraftRecords((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || 'H',
        note,
      },
    }));
  };

  const setAllPresent = () => {
    const next: Record<string, AttendanceRecord> = {};
    classStudents.forEach((st) => {
      next[st.id] = { status: 'H', note: draftRecords[st.id]?.note || '' };
    });
    setDraftRecords(next);
  };

  const handleSaveAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (classStudents.length === 0) {
      showValidationAlert(
        'Siswa Belum Ada',
        'Kelas ini belum memiliki siswa. Silakan input data siswa terlebih dahulu di menu Input Data Kelas.'
      );
      return;
    }

    const existing = editingSessionId
      ? db.attendanceSessions.find((s) => s.id === editingSessionId)
      : null;
    const now = new Date().toISOString();

    confirmAndExecute({
      actionType: existing ? 'edit' : 'add',
      title: existing ? 'Konfirmasi Perubahan Absensi' : 'Konfirmasi Penyimpanan Absensi',
      description: existing
        ? `Apakah Anda yakin ingin memperbarui catatan absensi kelas ${activeClass.nama} tanggal ${selectedDate}?`
        : `Apakah Anda yakin ingin menyimpan absensi baru kelas ${activeClass.nama} tanggal ${selectedDate}?`,
      detailText: `Hadir: ${summaryCounts.H} · Sakit: ${summaryCounts.S} · Ijin: ${summaryCounts.I} · Dispen: ${summaryCounts.D} · Alpa: ${summaryCounts.A}`,
      successMessage: existing
        ? `Absensi kelas ${activeClass.nama} tanggal ${selectedDate} berhasil diperbarui.`
        : `Absensi kelas ${activeClass.nama} tanggal ${selectedDate} berhasil disimpan.`,
      onConfirm: async () => {
        if (existing) {
          await onUpdateDb((prev) => ({
            ...prev,
            attendanceSessions: prev.attendanceSessions.map((s) =>
              s.id === existing.id
                ? {
                    ...s,
                    date: selectedDate,
                    pertemuanKe: pertemuanKe.trim(),
                    materi: materi.trim(),
                    records: draftRecords,
                    updatedAt: now,
                  }
                : s
            ),
          }));
        } else {
          const newId = generateId('abs');
          await onUpdateDb((prev) => ({
            ...prev,
            attendanceSessions: [
              ...prev.attendanceSessions,
              {
                id: newId,
                classId: activeClass.id,
                date: selectedDate,
                pertemuanKe: pertemuanKe.trim(),
                materi: materi.trim(),
                records: draftRecords,
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setEditingSessionId(newId);
        }
      },
    });
  };

  const handleDeleteSession = (session: AttendanceSession) => {
    if (!activeClass) return;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Absensi',
      description: `Apakah Anda yakin ingin menghapus rekaman absensi kelas ${activeClass.nama} tanggal ${session.date}?`,
      detailText: session.materi ? `Materi: ${session.materi}` : `Tanggal: ${session.date}`,
      successMessage: `Rekaman absensi tanggal ${session.date} berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          attendanceSessions: prev.attendanceSessions.filter((s) => s.id !== session.id),
        }));
        if (editingSessionId === session.id) {
          setEditingSessionId(null);
        }
      },
    });
  };

  const handleOpenEditSession = (session: AttendanceSession) => {
    setSelectedDate(session.date);
    setEditingSessionId(session.id);
    setActiveTab('input');
  };

  const handleExportSessionDocx = async (session: AttendanceSession) => {
    if (!activeClass) return;
    await exportDailyAttendanceDocx({
      settings: db.settings,
      classRoom: activeClass,
      students: classStudents,
      session,
    });
    setDownloadTargetSession(null);
  };

  const handleExportSessionPdf = async (session: AttendanceSession) => {
    if (!activeClass) return;
    await exportDailyAttendancePdf({
      settings: db.settings,
      classRoom: activeClass,
      students: classStudents,
      session,
    });
    setDownloadTargetSession(null);
  };

  const handlePrint = () => {
    setRekapPrintModalOpen(true);
  };

  const handleDownloadRecapPdf = async () => {
    if (!activeClass) return;
    if (classStudents.length === 0) {
      showValidationAlert(
        'Belum Ada Siswa',
        'Kelas ini belum memiliki siswa untuk dicetak sebagai rekap absensi.'
      );
      return;
    }
    await exportAttendanceRecapPdf({
      settings: db.settings,
      classRoom: activeClass,
      sessions: classSessions,
      rows: studentSummaryRows,
    });
    setRekapPrintModalOpen(false);
  };

  const handleDownloadJournalPdf = async () => {
    if (!activeClass) return;
    if (classSessions.length === 0) {
      showValidationAlert(
        'Belum Ada Sesi Pertemuan',
        'Belum ada sesi absensi/pertemuan tersimpan untuk dicetak sebagai jurnal mengajar.'
      );
      return;
    }
    await exportTeachingJournalPdf({
      settings: db.settings,
      classRoom: activeClass,
      sessions: classSessions,
    });
    setRekapPrintModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Absensi Siswa</h1>
          <p className="mt-1 text-sm text-slate-600">
            Catat kehadiran siswa (Hadir, Sakit, Ijin, Dispen, Alpa) serta kelola rekap dan cetak laporan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('input')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'input'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Input Absensi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rekap')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'rekap'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Riwayat & Rekap ({classSessions.length})
            </button>
          </div>

          {activeClass && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak Rekap
            </button>
          )}
        </div>
      </div>

      {db.classes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
            <ClipboardCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            Belum Ada Data Kelas
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Tambahkan kelas dan siswa terlebih dahulu pada menu Input Data Kelas agar dapat melakukan absensi.
          </p>
        </div>
      ) : (
        <>
          {/* Class Selector */}
          <div className="no-print rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Pilih Kelas</label>
              <select
                value={activeClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setEditingSessionId(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {db.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama} {c.mataPelajaran ? `— ${c.mataPelajaran}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {activeTab === 'input' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setEditingSessionId(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Pertemuan Ke-
                  </label>
                  <input
                    type="text"
                    value={pertemuanKe}
                    onChange={(e) => setPertemuanKe(e.target.value)}
                    placeholder="Contoh: 1"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Materi / Catatan Pertemuan
                  </label>
                  <input
                    type="text"
                    value={materi}
                    onChange={(e) => setMateri(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          {activeTab === 'input' && activeClass && (
            <form
              onSubmit={handleSaveAttendance}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="border-b border-slate-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-700 tabular-nums">
                  <span>
                    Mode: {editingSessionId ? 'Revisi Absensi Tersimpan' : 'Input Absensi Baru'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700">Hadir (H): {summaryCounts.H}</span>
                  <span className="text-amber-700">Sakit (S): {summaryCounts.S}</span>
                  <span className="text-amber-800">Ijin (I): {summaryCounts.I}</span>
                  <span className="text-blue-700">Dispen (D): {summaryCounts.D}</span>
                  <span className="text-red-700">Alpa (A): {summaryCounts.A}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={setAllPresent}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-700" />
                    Set Semua Hadir (H)
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {editingSessionId ? 'Simpan Perubahan Absensi' : 'Simpan Absensi'}
                  </button>
                </div>
              </div>

              {classStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-600">
                  Belum ada siswa terdaftar pada kelas {activeClass.nama}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4 w-12">No</th>
                        <th className="py-2.5 px-4">Nama Siswa</th>
                        <th className="py-2.5 px-4">Status Kehadiran</th>
                        <th className="py-2.5 px-4">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {classStudents.map((st, idx) => {
                        const current = draftRecords[st.id] || { status: 'H', note: '' };
                        return (
                          <tr key={st.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4">
                              <p className="font-medium text-slate-900">{st.nama}</p>
                              {st.nis && (
                                <p className="font-mono text-xs text-slate-500 tabular-nums">
                                  NIS: {st.nis}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {STATUS_OPTIONS.map((opt) => {
                                  const isSelected = current.status === opt.code;
                                  return (
                                    <button
                                      key={opt.code}
                                      type="button"
                                      onClick={() => setStudentStatus(st.id, opt.code)}
                                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                        isSelected
                                          ? opt.activeClass
                                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      {opt.code} · {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-2.5 px-4">
                              <input
                                type="text"
                                value={current.note}
                                onChange={(e) => setStudentNote(st.id, e.target.value)}
                                placeholder="Keterangan (opsional)"
                                className="w-full min-w-[180px] rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </form>
          )}

          {activeTab === 'rekap' && activeClass && (
            <div className="space-y-6">
              {/* Printable Letterhead */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 print-container">
                <PrintReportHeader
                  settings={db.settings}
                  reportTitle={`REKAPITULASI ABSENSI SISWA — KELAS ${activeClass.nama}`}
                  reportSubtitle={[
                    activeClass.mataPelajaran ? `Mata Pelajaran: ${activeClass.mataPelajaran}` : '',
                    activeClass.tahunAjaran ? `Tahun Ajaran: ${activeClass.tahunAjaran}` : '',
                    `Total Pertemuan Tercatat: ${classSessions.length}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />

                <div className="no-print mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Rekapitulasi Kehadiran — {activeClass.nama}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Akumulasi dari {classSessions.length} sesi pertemuan tersimpan
                    </p>
                  </div>
                </div>

                {classStudents.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    Belum ada siswa terdaftar pada kelas ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse border border-slate-200">
                      <thead>
                        <tr className="bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
                          <th className="py-2 px-3 border-r border-slate-200 w-10">No</th>
                          <th className="py-2 px-3 border-r border-slate-200">NIS</th>
                          <th className="py-2 px-3 border-r border-slate-200">Nama Siswa</th>
                          <th className="py-2 px-3 border-r border-slate-200 text-center">H</th>
                          <th className="py-2 px-3 border-r border-slate-200 text-center">S</th>
                          <th className="py-2 px-3 border-r border-slate-200 text-center">I</th>
                          <th className="py-2 px-3 border-r border-slate-200 text-center">D</th>
                          <th className="py-2 px-3 border-r border-slate-200 text-center">A</th>
                          <th className="py-2 px-3 text-right">% Hadir</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {studentSummaryRows.map((row, idx) => (
                          <tr key={row.student.id}>
                            <td className="py-2 px-3 border-r border-slate-200 font-mono tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 font-mono tabular-nums">
                              {row.student.nis || '-'}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-900">
                              {row.student.nama}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums">
                              {row.counts.H}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums">
                              {row.counts.S}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums">
                              {row.counts.I}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums">
                              {row.counts.D}
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums text-red-700 font-semibold">
                              {row.counts.A}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                              {row.pctHadir}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <PrintSignatureFooter settings={db.settings} />
              </div>

              {/* Session History Table (Screen Only) */}
              <div className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Riwayat Sesi Pertemuan ({classSessions.length})
                  </h3>
                </div>
                {classSessions.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    Belum ada sesi absensi yang disimpan untuk kelas {activeClass.nama}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-2.5 px-4">Tanggal</th>
                          <th className="py-2.5 px-4">Pertemuan</th>
                          <th className="py-2.5 px-4">Materi</th>
                          <th className="py-2.5 px-4">Ringkasan (H/S/I/D/A)</th>
                          <th className="py-2.5 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {classSessions.map((ses) => {
                          const counts = { H: 0, S: 0, I: 0, D: 0, A: 0 };
                          Object.values(ses.records).forEach((r) => {
                            if (counts[r.status] !== undefined) counts[r.status] += 1;
                          });
                          return (
                            <tr key={ses.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-900 tabular-nums">
                                {ses.date}
                              </td>
                              <td className="py-2.5 px-4 text-xs text-slate-700">
                                {ses.pertemuanKe ? `Ke-${ses.pertemuanKe}` : '-'}
                              </td>
                              <td className="py-2.5 px-4 text-xs text-slate-700">
                                {ses.materi || '-'}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                                H:{counts.H} · S:{counts.S} · I:{counts.I} · D:{counts.D} · A:{counts.A}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setDownloadTargetSession(ses)}
                                    title="Cetak / Download daftar hadir harian (DOCX / PDF)"
                                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditSession(ses)}
                                    title="Revisi absensi"
                                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSession(ses)}
                                    title="Hapus sesi"
                                    className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Pilihan Format Download Daftar Hadir Harian */}
      {downloadTargetSession && activeClass && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Download Daftar Hadir Harian
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Kelas {activeClass.nama} · Tanggal {downloadTargetSession.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDownloadTargetSession(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => handleExportSessionDocx(downloadTargetSession)}
                className="w-full flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/50"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-4 w-4 text-blue-700 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Format DOCX (.docx)</p>
                    <p className="text-[11px] text-slate-500">Dokumen Microsoft Word siap edit</p>
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => handleExportSessionPdf(downloadTargetSession)}
                className="w-full flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-red-300 hover:bg-red-50/50"
              >
                <div className="flex items-center gap-3">
                  <Printer className="h-4 w-4 text-red-700 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Format PDF (.pdf)</p>
                    <p className="text-[11px] text-slate-500">Dokumen PDF siap cetak ukuran A4</p>
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pilihan Cetak Rekap Absensi / Jurnal Mengajar (PDF) */}
      {rekapPrintModalOpen && activeClass && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Cetak Laporan PDF
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Kelas {activeClass.nama} · Pilih jenis laporan PDF yang akan dicetak
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRekapPrintModalOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadRecapPdf}
                className="w-full flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/50"
              >
                <div className="flex items-center gap-3">
                  <ClipboardCheck className="h-4 w-4 text-blue-700 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Cetak Rekap Absensi</p>
                    <p className="text-[11px] text-slate-500">
                      Akumulasi H/S/I/D/A &amp; persentase hadir (.pdf)
                    </p>
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleDownloadJournalPdf}
                className="w-full flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/50"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-4 w-4 text-emerald-700 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Cetak Jurnal Mengajar</p>
                    <p className="text-[11px] text-slate-500">
                      Daftar pertemuan, tanggal, materi &amp; kehadiran (.pdf)
                    </p>
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
