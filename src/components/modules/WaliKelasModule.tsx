import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CoachingLog,
  DigdayaDatabase,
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

  // Sinkronkan ringkasan kontrol siswa (Absensi + Nilai di bawah KKM)
  const studentControlList = useMemo(() => {
    const classSessions = db.attendanceSessions.filter((s) => s.classId === activeClassId);
    const classAssessments = db.assessments.filter((a) => a.classId === activeClassId);

    return classStudents.map((st) => {
      let sakit = 0;
      let ijin = 0;
      let dispen = 0;
      let alpa = 0;
      classSessions.forEach((ses) => {
        const stRec = ses.records[st.id];
        if (!stRec) return;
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
        sakit,
        ijin,
        dispen,
        alpa,
        remidiCount,
        logCount,
      };
    });
  }, [classStudents, db.attendanceSessions, db.assessments, db.waliKelasLogs, activeClassId]);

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

          {/* Kontrol Ringkas Kondisi Siswa (Screen Only) */}
          {activeClass && (
            <div className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Kontrol Kondisi Siswa — {activeClass.nama}
                </h2>
                <p className="text-xs text-slate-500">
                  Tersinkron otomatis dengan rekaman Absensi dan Penilaian kelas
                </p>
              </div>
              {studentControlList.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  Belum ada siswa terdaftar pada kelas {activeClass.nama}.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-2 px-4">Nama Siswa</th>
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
                              row.remidiCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-700'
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
