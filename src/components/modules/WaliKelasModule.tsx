import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  CheckSquare,
  GraduationCap,
  History,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  CoachingLog,
  DigdayaDatabase,
  WaliKelasAttendanceSession,
  WaliKelasCategory,
} from '../../types/digdaya';
import { generateId } from '../../utils/storage';
import { useActionModal } from '../ActionModalProvider';
import { PrintReportHeader, PrintSignatureFooter } from '../PrintReportLayout';
import { exportWaliKelasReportPdf } from '../../utils/exportWaliKelasPdf';

interface WaliKelasModuleProps {
  db: DigdayaDatabase;
  onUpdateDb: (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => Promise<void>;
}

const JENIS_OPTIONS: WaliKelasCategory[] = [
  'Pembinaan',
  'Pembimbingan',
  'Problem Solving',
];

const WK_ATTENDANCE_OPTIONS: Array<{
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

export function WaliKelasModule({ db, onUpdateDb }: WaliKelasModuleProps) {
  const { confirmAndExecute, showValidationAlert } = useActionModal();
  const waliKelasClasses = useMemo(
    () => db.classes.filter((c) => Boolean(c.isWaliKelas)),
    [db.classes]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => db.classes.find((c) => Boolean(c.isWaliKelas))?.id || ''
  );
  const [filterStudentId, setFilterStudentId] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Proses' | 'Selesai'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // State Absensi Khusus Wali Kelas (terpisah dari menu Absensi Mapel)
  const [controlTab, setControlTab] = useState<'rekap' | 'input-absensi' | 'riwayat-absensi'>(
    'rekap'
  );
  const [wkAttDate, setWkAttDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [wkAttNote, setWkAttNote] = useState<string>('');
  const [wkEditingAttId, setWkEditingAttId] = useState<string | null>(null);
  const [wkDraftRecords, setWkDraftRecords] = useState<Record<string, AttendanceRecord>>({});

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<CoachingLog | null>(null);
  const [formStudentId, setFormStudentId] = useState('');
  const [formTanggal, setFormTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [formJenis, setFormJenis] = useState<WaliKelasCategory>('Pembinaan');
  const [formPermasalahan, setFormPermasalahan] = useState('');
  const [formAkarMasalah, setFormAkarMasalah] = useState('');
  const [formSolusi, setFormSolusi] = useState('');
  const [formTindakLanjut, setFormTindakLanjut] = useState('');
  const [formStatus, setFormStatus] = useState<'Proses' | 'Selesai'>('Proses');

  const activeClassId = useMemo(() => {
    if (waliKelasClasses.some((c) => c.id === selectedClassId)) return selectedClassId;
    return waliKelasClasses[0]?.id || '';
  }, [waliKelasClasses, selectedClassId]);

  const activeClass = useMemo(
    () => waliKelasClasses.find((c) => c.id === activeClassId) || null,
    [waliKelasClasses, activeClassId]
  );

  const classStudents = useMemo(
    () =>
      db.students
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => a.orderIndex - b.orderIndex || a.nama.localeCompare(b.nama, 'id')),
    [db.students, activeClassId]
  );

  const classWaliAttendanceSessions = useMemo(
    () =>
      (db.waliKelasAttendanceSessions || [])
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [db.waliKelasAttendanceSessions, activeClassId]
  );

  // Sinkronkan draft absensi khusus Wali Kelas saat kelas/tanggal/sesi berubah
  useEffect(() => {
    if (!activeClassId) {
      setWkDraftRecords({});
      setWkEditingAttId(null);
      setWkAttNote('');
      return;
    }

    const sessions = db.waliKelasAttendanceSessions || [];
    const matching = wkEditingAttId
      ? sessions.find((s) => s.id === wkEditingAttId && s.classId === activeClassId)
      : sessions.find((s) => s.classId === activeClassId && s.date === wkAttDate);

    if (matching) {
      setWkEditingAttId(matching.id);
      setWkAttNote(matching.note);
      const next: Record<string, AttendanceRecord> = {};
      classStudents.forEach((st) => {
        next[st.id] = matching.records[st.id] || { status: 'H', note: '' };
      });
      setWkDraftRecords(next);
    } else {
      setWkEditingAttId(null);
      setWkAttNote('');
      const next: Record<string, AttendanceRecord> = {};
      classStudents.forEach((st) => {
        next[st.id] = { status: 'H', note: '' };
      });
      setWkDraftRecords(next);
    }
  }, [activeClassId, wkAttDate, wkEditingAttId, db.waliKelasAttendanceSessions, classStudents]);

  const wkSummaryCounts = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = { H: 0, S: 0, I: 0, D: 0, A: 0 };
    classStudents.forEach((st) => {
      const status = wkDraftRecords[st.id]?.status || 'H';
      counts[status] += 1;
    });
    return counts;
  }, [classStudents, wkDraftRecords]);

  // Sinkronkan ringkasan kontrol siswa (Absensi Khusus Wali Kelas + Nilai di bawah KKM)
  const studentControlList = useMemo(() => {
    const classAssessments = db.assessments.filter((a) => a.classId === activeClassId);

    return classStudents.map((st) => {
      let hadir = 0;
      let sakit = 0;
      let ijin = 0;
      let dispen = 0;
      let alpa = 0;
      classWaliAttendanceSessions.forEach((ses) => {
        const stRec = ses.records[st.id];
        if (!stRec) return;
        if (stRec.status === 'H') hadir += 1;
        if (stRec.status === 'S') sakit += 1;
        if (stRec.status === 'I') ijin += 1;
        if (stRec.status === 'D') dispen += 1;
        if (stRec.status === 'A') alpa += 1;
      });

      let remidiCount = 0;
      classAssessments.forEach((asmt) => {
        const score = asmt.scores[st.id]?.score;
        if (score !== null && score !== undefined && score < asmt.kkm) {
          remidiCount += 1;
        }
      });

      const logCount = db.waliKelasLogs.filter((l) => l.studentId === st.id).length;

      return {
        student: st,
        hadir,
        sakit,
        ijin,
        dispen,
        alpa,
        remidiCount,
        logCount,
      };
    });
  }, [classStudents, classWaliAttendanceSessions, db.assessments, db.waliKelasLogs, activeClassId]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.waliKelasLogs
      .filter((log) => log.classId === activeClassId)
      .filter((log) => (filterStudentId === 'ALL' ? true : log.studentId === filterStudentId))
      .filter((log) => (filterStatus === 'ALL' ? true : log.status === filterStatus))
      .filter((log) => {
        if (!q) return true;
        const st = db.students.find((s) => s.id === log.studentId);
        return (
          (st?.nama || '').toLowerCase().includes(q) ||
          log.permasalahan.toLowerCase().includes(q) ||
          log.solusi.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.localeCompare(a.createdAt));
  }, [db.waliKelasLogs, db.students, activeClassId, filterStudentId, filterStatus, searchQuery]);

  const openNewLogModal = (preselectedStudentId?: string) => {
    if (classStudents.length === 0) {
      showValidationAlert(
        'Siswa Belum Tersedia',
        'Silakan tambahkan siswa pada kelas ini terlebih dahulu melalui Input Data Kelas.'
      );
      return;
    }
    setEditingLog(null);
    setFormStudentId(preselectedStudentId || classStudents[0].id);
    setFormTanggal(new Date().toISOString().slice(0, 10));
    setFormJenis('Pembinaan');
    setFormPermasalahan('');
    setFormAkarMasalah('');
    setFormSolusi('');
    setFormTindakLanjut('');
    setFormStatus('Proses');
    setModalOpen(true);
  };

  const openEditLogModal = (log: CoachingLog) => {
    setEditingLog(log);
    setFormStudentId(log.studentId);
    setFormTanggal(log.tanggal);
    setFormJenis(log.jenis);
    setFormPermasalahan(log.permasalahan);
    setFormAkarMasalah(log.akarMasalah);
    setFormSolusi(log.solusi);
    setFormTindakLanjut(log.tindakLanjut);
    setFormStatus(log.status);
    setModalOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (!formStudentId || !formPermasalahan.trim() || !formSolusi.trim()) {
      showValidationAlert(
        'Data Belum Lengkap',
        'Siswa, topik/permasalahan, dan langkah solusi pembinaan wajib diisi.'
      );
      return;
    }

    const studentName =
      db.students.find((s) => s.id === formStudentId)?.nama || 'Siswa';
    const now = new Date().toISOString();

    if (editingLog) {
      confirmAndExecute({
        actionType: 'edit',
        title: 'Konfirmasi Perubahan Catatan Wali Kelas',
        description: `Apakah Anda yakin ingin mengubah catatan ${formJenis} untuk siswa "${studentName}"?`,
        detailText: `Tanggal: ${formTanggal} · Status: ${formStatus}`,
        successMessage: `Catatan ${formJenis} untuk "${studentName}" berhasil diperbarui.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            waliKelasLogs: prev.waliKelasLogs.map((item) =>
              item.id === editingLog.id
                ? {
                    ...item,
                    studentId: formStudentId,
                    tanggal: formTanggal,
                    jenis: formJenis,
                    permasalahan: formPermasalahan.trim(),
                    akarMasalah: formAkarMasalah.trim(),
                    solusi: formSolusi.trim(),
                    tindakLanjut: formTindakLanjut.trim(),
                    status: formStatus,
                    updatedAt: now,
                  }
                : item
            ),
          }));
          setModalOpen(false);
        },
      });
    } else {
      const newId = generateId('wk');
      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Penambahan Catatan Wali Kelas',
        description: `Apakah Anda yakin ingin menyimpan catatan ${formJenis} baru untuk "${studentName}"?`,
        detailText: `Kelas: ${activeClass.nama} · Tanggal: ${formTanggal}`,
        successMessage: `Catatan ${formJenis} untuk "${studentName}" berhasil ditambahkan.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            waliKelasLogs: [
              ...prev.waliKelasLogs,
              {
                id: newId,
                studentId: formStudentId,
                classId: activeClass.id,
                tanggal: formTanggal,
                jenis: formJenis,
                permasalahan: formPermasalahan.trim(),
                akarMasalah: formAkarMasalah.trim(),
                solusi: formSolusi.trim(),
                tindakLanjut: formTindakLanjut.trim(),
                status: formStatus,
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setModalOpen(false);
        },
      });
    }
  };

  const handleToggleStatus = (log: CoachingLog) => {
    const nextStatus = log.status === 'Proses' ? 'Selesai' : 'Proses';
    const studentName = db.students.find((s) => s.id === log.studentId)?.nama || 'Siswa';
    confirmAndExecute({
      actionType: 'edit',
      title: 'Konfirmasi Perubahan Status Penanganan',
      description: `Ubah status penanganan "${studentName}" menjadi "${nextStatus}"?`,
      detailText: `${log.jenis} · ${log.permasalahan}`,
      successMessage: `Status penanganan siswa "${studentName}" berhasil diubah menjadi ${nextStatus}.`,
      onConfirm: async () => {
        const now = new Date().toISOString();
        await onUpdateDb((prev) => ({
          ...prev,
          waliKelasLogs: prev.waliKelasLogs.map((item) =>
            item.id === log.id ? { ...item, status: nextStatus, updatedAt: now } : item
          ),
        }));
      },
    });
  };

  const handleDeleteLog = (log: CoachingLog) => {
    const studentName = db.students.find((s) => s.id === log.studentId)?.nama || 'Siswa';
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Catatan Wali Kelas',
      description: `Apakah Anda yakin ingin menghapus catatan ${log.jenis} milik "${studentName}"?`,
      detailText: `Tanggal: ${log.tanggal} · ${log.permasalahan}`,
      successMessage: `Catatan wali kelas untuk "${studentName}" berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          waliKelasLogs: prev.waliKelasLogs.filter((item) => item.id !== log.id),
        }));
      },
    });
  };

  // Handlers Absensi Khusus Wali Kelas
  const setWkStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setWkDraftRecords((prev) => ({
      ...prev,
      [studentId]: {
        status,
        note: prev[studentId]?.note || '',
      },
    }));
  };

  const setWkStudentNote = (studentId: string, note: string) => {
    setWkDraftRecords((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || 'H',
        note,
      },
    }));
  };

  const setWkAllPresent = () => {
    const next: Record<string, AttendanceRecord> = {};
    classStudents.forEach((st) => {
      next[st.id] = { status: 'H', note: wkDraftRecords[st.id]?.note || '' };
    });
    setWkDraftRecords(next);
  };

  const handleSaveWkAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (classStudents.length === 0) {
      showValidationAlert(
        'Siswa Belum Tersedia',
        'Kelas ini belum memiliki siswa. Silakan tambahkan siswa melalui menu Input Data Kelas.'
      );
      return;
    }

    const sessions = db.waliKelasAttendanceSessions || [];
    const existing = wkEditingAttId ? sessions.find((s) => s.id === wkEditingAttId) : null;
    const now = new Date().toISOString();

    confirmAndExecute({
      actionType: existing ? 'edit' : 'add',
      title: existing
        ? 'Konfirmasi Perubahan Absensi Wali Kelas'
        : 'Konfirmasi Penyimpanan Absensi Wali Kelas',
      description: existing
        ? `Perbarui absensi khusus Wali Kelas ${activeClass.nama} tanggal ${wkAttDate}?`
        : `Simpan absensi harian Wali Kelas ${activeClass.nama} tanggal ${wkAttDate}?`,
      detailText: `Hadir: ${wkSummaryCounts.H} · Sakit: ${wkSummaryCounts.S} · Ijin: ${wkSummaryCounts.I} · Dispen: ${wkSummaryCounts.D} · Alpa: ${wkSummaryCounts.A}`,
      successMessage: existing
        ? `Absensi Wali Kelas ${activeClass.nama} tanggal ${wkAttDate} berhasil diperbarui.`
        : `Absensi Wali Kelas ${activeClass.nama} tanggal ${wkAttDate} berhasil disimpan.`,
      onConfirm: async () => {
        if (existing) {
          await onUpdateDb((prev) => ({
            ...prev,
            waliKelasAttendanceSessions: (prev.waliKelasAttendanceSessions || []).map((s) =>
              s.id === existing.id
                ? {
                    ...s,
                    date: wkAttDate,
                    note: wkAttNote.trim(),
                    records: wkDraftRecords,
                    updatedAt: now,
                  }
                : s
            ),
          }));
        } else {
          const newId = generateId('wka');
          await onUpdateDb((prev) => ({
            ...prev,
            waliKelasAttendanceSessions: [
              ...(prev.waliKelasAttendanceSessions || []),
              {
                id: newId,
                classId: activeClass.id,
                date: wkAttDate,
                note: wkAttNote.trim(),
                records: wkDraftRecords,
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setWkEditingAttId(newId);
        }
      },
    });
  };

  const handleEditWkAttendanceSession = (ses: WaliKelasAttendanceSession) => {
    setWkAttDate(ses.date);
    setWkEditingAttId(ses.id);
    setControlTab('input-absensi');
  };

  const handleDeleteWkAttendanceSession = (ses: WaliKelasAttendanceSession) => {
    if (!activeClass) return;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Hapus Absensi Wali Kelas',
      description: `Apakah Anda yakin ingin menghapus catatan absensi Wali Kelas ${activeClass.nama} tanggal ${ses.date}?`,
      detailText: ses.note ? `Catatan: ${ses.note}` : `Tanggal: ${ses.date}`,
      successMessage: `Absensi Wali Kelas tanggal ${ses.date} berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          waliKelasAttendanceSessions: (prev.waliKelasAttendanceSessions || []).filter(
            (s) => s.id !== ses.id
          ),
        }));
        if (wkEditingAttId === ses.id) {
          setWkEditingAttId(null);
        }
      },
    });
  };

  const handlePrintPdf = async () => {
    if (!activeClass) return;
    if (filteredLogs.length === 0) {
      showValidationAlert(
        'Belum Ada Catatan',
        'Belum ada catatan pembinaan wali kelas untuk dicetak pada filter saat ini.'
      );
      return;
    }

    const filterStudentName =
      filterStudentId === 'ALL'
        ? 'Semua Siswa'
        : db.students.find((s) => s.id === filterStudentId)?.nama || 'Semua Siswa';
    const filterStatusLabel =
      filterStatus === 'ALL'
        ? 'Semua Status'
        : filterStatus === 'Proses'
          ? 'Dalam Proses'
          : 'Selesai';

    await exportWaliKelasReportPdf({
      settings: db.settings,
      classRoom: activeClass,
      logs: filteredLogs,
      students: db.students,
      filterStudentName,
      filterStatusLabel,
    });
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Wali Kelas — Kontrol, Pembinaan & Problem Solving
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau kehadiran serta ketuntasan siswa, dan catat pembinaan, pembimbingan, maupun penyelesaian masalah.
          </p>
        </div>

        {activeClass && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak Laporan
            </button>
            <button
              type="button"
              onClick={() => openNewLogModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Catatan Pembinaan
            </button>
          </div>
        )}
      </div>

      {waliKelasClasses.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {db.classes.length === 0
              ? 'Belum Ada Data Kelas'
              : 'Belum Ada Kelas Wali Kelas yang Dipilih'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {db.classes.length === 0
              ? 'Tambahkan kelas dan data siswa terlebih dahulu pada menu Input Data Kelas.'
              : 'Centang opsi "Bagian dari wali kelas" pada kelas terkait di menu Input Data Kelas agar siswa ditampilkan di sini.'}
          </p>
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="no-print rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Kelas</label>
              <select
                value={activeClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setFilterStudentId('ALL');
                  setWkEditingAttId(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {waliKelasClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Filter Siswa</label>
              <select
                value={filterStudentId}
                onChange={(e) => setFilterStudentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="ALL">Semua Siswa</option>
                {classStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'Proses' | 'Selesai')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="Proses">Dalam Proses</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cari Catatan</label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nama / masalah / solusi..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Kontrol Ringkas Kondisi & Absensi Khusus Wali Kelas (Screen Only) */}
          {activeClass && (
            <div className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Kontrol Kondisi &amp; Absensi Wali Kelas — {activeClass.nama}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Absensi harian khusus Wali Kelas ({classWaliAttendanceSessions.length} hari tercatat, terpisah dari menu Absensi Mapel) · Nilai &lt; KKM &amp; Catatan
                  </p>
                </div>

                <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-1 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setControlTab('rekap')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      controlTab === 'rekap'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rekap Kondisi
                  </button>
                  <button
                    type="button"
                    onClick={() => setControlTab('input-absensi')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      controlTab === 'input-absensi'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <CalendarCheck className="h-3.5 w-3.5" />
                    Input Absensi Wali Kelas
                  </button>
                  <button
                    type="button"
                    onClick={() => setControlTab('riwayat-absensi')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      controlTab === 'riwayat-absensi'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    Riwayat ({classWaliAttendanceSessions.length})
                  </button>
                </div>
              </div>

              {studentControlList.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  Belum ada siswa terdaftar pada kelas {activeClass.nama}.
                </p>
              ) : controlTab === 'rekap' ? (
                <>
                  {classWaliAttendanceSessions.length === 0 && (
                    <div className="border-b border-blue-100 bg-blue-50/70 px-5 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-blue-900">
                        Belum ada absensi harian Wali Kelas untuk kelas {activeClass.nama}. Data absensi di sini terpisah dari menu Absensi Mapel.
                      </p>
                      <button
                        type="button"
                        onClick={() => setControlTab('input-absensi')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap self-start sm:self-auto"
                      >
                        <CalendarCheck className="h-3.5 w-3.5" />
                        Isi Absensi Wali Kelas
                      </button>
                    </div>
                  )}
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-slate-50">
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="py-2 px-4">Nama Siswa</th>
                          <th className="py-2 px-4 text-center">Hadir</th>
                          <th className="py-2 px-4 text-center">Sakit</th>
                          <th className="py-2 px-4 text-center">Ijin</th>
                          <th className="py-2 px-4 text-center">Dispen</th>
                          <th className="py-2 px-4 text-center">Alpa</th>
                          <th className="py-2 px-4 text-center">Nilai &lt; KKM</th>
                          <th className="py-2 px-4 text-center">Catatan</th>
                          <th className="py-2 px-4 text-right">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {studentControlList.map((row) => (
                          <tr key={row.student.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-4 font-medium text-slate-900">
                              {row.student.nama}
                            </td>
                            <td className="py-2 px-4 text-center font-mono tabular-nums text-emerald-700">
                              {row.hadir}
                            </td>
                            <td className="py-2 px-4 text-center font-mono tabular-nums">
                              {row.sakit}
                            </td>
                            <td className="py-2 px-4 text-center font-mono tabular-nums">
                              {row.ijin}
                            </td>
                            <td className="py-2 px-4 text-center font-mono tabular-nums">
                              {row.dispen}
                            </td>
                            <td
                              className={`py-2 px-4 text-center font-mono tabular-nums ${
                                row.alpa > 0 ? 'text-red-700 font-semibold' : 'text-slate-700'
                              }`}
                            >
                              {row.alpa}
                            </td>
                            <td
                              className={`py-2 px-4 text-center font-mono tabular-nums ${
                                row.remidiCount > 0
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-700'
                              }`}
                            >
                              {row.remidiCount}
                            </td>
                            <td className="py-2 px-4 text-center font-mono tabular-nums">
                              {row.logCount}
                            </td>
                            <td className="py-2 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openNewLogModal(row.student.id)}
                                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                              >
                                + Catat Pembinaan
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : controlTab === 'input-absensi' ? (
                <form onSubmit={handleSaveWkAttendance}>
                  <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-slate-700">
                        Tanggal Harian
                      </label>
                      <input
                        type="date"
                        value={wkAttDate}
                        onChange={(e) => {
                          setWkAttDate(e.target.value);
                          setWkEditingAttId(null);
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-medium text-slate-700">
                        Catatan Harian Wali Kelas (Opsional)
                      </label>
                      <input
                        type="text"
                        value={wkAttNote}
                        onChange={(e) => setWkAttNote(e.target.value)}
                        placeholder="Misal: Apel pagi, pembiasaan, atau keterangan kelas"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={setWkAllPresent}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <CheckSquare className="h-3.5 w-3.5 text-emerald-700" />
                        Semua Hadir
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {wkEditingAttId ? 'Perbarui Absensi' : 'Simpan Absensi'}
                      </button>
                    </div>
                  </div>

                  <div className="border-b border-slate-200 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-medium text-slate-800">
                        {wkEditingAttId ? 'Mode Revisi Tanggal Tersimpan' : 'Input Hari Baru'}
                      </span>
                      <span className="text-emerald-700 font-medium">H: {wkSummaryCounts.H}</span>
                      <span className="text-amber-700 font-medium">S: {wkSummaryCounts.S}</span>
                      <span className="text-amber-800 font-medium">I: {wkSummaryCounts.I}</span>
                      <span className="text-blue-700 font-medium">D: {wkSummaryCounts.D}</span>
                      <span className="text-red-700 font-medium">A: {wkSummaryCounts.A}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      H=Hadir · S=Sakit · I=Ijin · D=Dispen · A=Alpa
                    </span>
                  </div>

                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-slate-50 z-10">
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="py-2 px-4 w-10">No</th>
                          <th className="py-2 px-4">Nama Siswa</th>
                          <th className="py-2 px-4">Kehadiran Harian</th>
                          <th className="py-2 px-4">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {classStudents.map((st, idx) => {
                          const current = wkDraftRecords[st.id] || { status: 'H', note: '' };
                          return (
                            <tr key={st.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-4 font-mono text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-4 font-medium text-slate-900">
                                {st.nama}
                              </td>
                              <td className="py-2 px-4">
                                <div className="inline-flex items-center gap-1">
                                  {WK_ATTENDANCE_OPTIONS.map((opt) => {
                                    const selected = current.status === opt.code;
                                    return (
                                      <button
                                        key={opt.code}
                                        type="button"
                                        title={opt.label}
                                        onClick={() => setWkStudentStatus(st.id, opt.code)}
                                        className={`h-7 w-7 rounded-md border text-xs font-semibold transition-colors ${
                                          selected
                                            ? opt.activeClass
                                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        {opt.code}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>
                              <td className="py-2 px-4">
                                <input
                                  type="text"
                                  value={current.note}
                                  onChange={(e) => setWkStudentNote(st.id, e.target.value)}
                                  placeholder="Alasan / catatan (opsional)"
                                  className="w-full min-w-[160px] rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </form>
              ) : classWaliAttendanceSessions.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-slate-600">
                    Belum ada riwayat absensi harian Wali Kelas untuk kelas {activeClass.nama}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setControlTab('input-absensi')}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    <CalendarCheck className="h-3.5 w-3.5" />
                    Input Absensi Wali Kelas
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-2 px-4">Tanggal</th>
                        <th className="py-2 px-4">Catatan Harian</th>
                        <th className="py-2 px-4">Ringkasan (H/S/I/D/A)</th>
                        <th className="py-2 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {classWaliAttendanceSessions.map((ses) => {
                        const counts = { H: 0, S: 0, I: 0, D: 0, A: 0 };
                        Object.values(ses.records).forEach((r) => {
                          if (counts[r.status] !== undefined) counts[r.status] += 1;
                        });
                        return (
                          <tr key={ses.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-4 font-mono text-slate-900 tabular-nums whitespace-nowrap">
                              {ses.date}
                            </td>
                            <td className="py-2 px-4 text-slate-700">{ses.note || '-'}</td>
                            <td className="py-2 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              H:{counts.H} · S:{counts.S} · I:{counts.I} · D:{counts.D} · A:{counts.A}
                            </td>
                            <td className="py-2 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleEditWkAttendanceSession(ses)}
                                  title="Revisi absensi hari ini"
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWkAttendanceSession(ses)}
                                  title="Hapus absensi hari ini"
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
          )}

          {/* Jurnal Pembinaan & Problem Solving (Printable) */}
          {activeClass && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 print-container">
              <PrintReportHeader
                settings={db.settings}
                reportTitle={`LAPORAN PEMBINAAN & PROBLEM SOLVING WALI KELAS — ${activeClass.nama}`}
                reportSubtitle={
                  activeClass.tahunAjaran ? `Tahun Ajaran: ${activeClass.tahunAjaran}` : undefined
                }
              />

              <div className="no-print mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Log Pembinaan, Pembimbingan & Problem Solving ({filteredLogs.length})
                  </h2>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Belum ada catatan pembinaan wali kelas yang tercatat untuk filter ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
                        <th className="py-2.5 px-3 border-r border-slate-200">Tanggal</th>
                        <th className="py-2.5 px-3 border-r border-slate-200">Siswa</th>
                        <th className="py-2.5 px-3 border-r border-slate-200">Layanan</th>
                        <th className="py-2.5 px-3 border-r border-slate-200">
                          Permasalahan & Akar Masalah
                        </th>
                        <th className="py-2.5 px-3 border-r border-slate-200">
                          Solusi & Tindak Lanjut
                        </th>
                        <th className="py-2.5 px-3 border-r border-slate-200">Status</th>
                        <th className="no-print py-2.5 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {filteredLogs.map((log) => {
                        const studentName =
                          db.students.find((s) => s.id === log.studentId)?.nama || 'Siswa terhapus';
                        return (
                          <tr key={log.id} className="align-top hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 border-r border-slate-200 font-mono tabular-nums whitespace-nowrap">
                              {log.tanggal}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 font-medium text-slate-900">
                              {studentName}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 text-slate-700 whitespace-nowrap">
                              {log.jenis}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800">
                              <p className="font-medium">{log.permasalahan}</p>
                              {log.akarMasalah && (
                                <p className="mt-1 text-slate-600">Akar: {log.akarMasalah}</p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800">
                              <p>{log.solusi}</p>
                              {log.tindakLanjut && (
                                <p className="mt-1 text-slate-600">
                                  Tindak lanjut: {log.tindakLanjut}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200 font-medium whitespace-nowrap">
                              <span
                                className={
                                  log.status === 'Selesai'
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }
                              >
                                {log.status}
                              </span>
                            </td>
                            <td className="no-print py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(log)}
                                  title="Ubah status Proses/Selesai"
                                  className="rounded p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditLogModal(log)}
                                  title="Ubah catatan"
                                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLog(log)}
                                  title="Hapus catatan"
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

              <PrintSignatureFooter settings={db.settings} roleLabel="Wali Kelas" />
            </div>
          )}
        </>
      )}

      {/* Modal Tambah/Edit Catatan Wali Kelas */}
      {modalOpen && activeClass && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingLog
                ? `Ubah Catatan Wali Kelas (${activeClass.nama})`
                : `Tambah Catatan Wali Kelas (${activeClass.nama})`}
            </h3>
            <form onSubmit={handleSubmitForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Siswa <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={formStudentId}
                    onChange={(e) => setFormStudentId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {classStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal</label>
                  <input
                    type="date"
                    value={formTanggal}
                    onChange={(e) => setFormTanggal(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Jenis Layanan</label>
                  <select
                    value={formJenis}
                    onChange={(e) => setFormJenis(e.target.value as WaliKelasCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {JENIS_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as 'Proses' | 'Selesai')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Proses">Dalam Proses</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Permasalahan / Topik Pembinaan <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={formPermasalahan}
                  onChange={(e) => setFormPermasalahan(e.target.value)}
                  placeholder="Jelaskan kondisi, kehadiran, atau kendala siswa..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Analisis / Akar Masalah
                </label>
                <input
                  type="text"
                  value={formAkarMasalah}
                  onChange={(e) => setFormAkarMasalah(e.target.value)}
                  placeholder="Opsional"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Solusi / Langkah Pembimbingan <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={formSolusi}
                  onChange={(e) => setFormSolusi(e.target.value)}
                  placeholder="Tindakan pembinaan, konseling, atau pemecahan masalah yang dilakukan..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Rencana Tindak Lanjut
                </label>
                <input
                  type="text"
                  value={formTindakLanjut}
                  onChange={(e) => setFormTindakLanjut(e.target.value)}
                  placeholder="Opsional (misal: Komunikasi dengan orang tua / evaluasi pekan depan)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  {editingLog ? 'Simpan Perubahan' : 'Tambahkan Catatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
