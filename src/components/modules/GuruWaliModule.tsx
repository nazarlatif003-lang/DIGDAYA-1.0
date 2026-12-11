import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  HeartHandshake,
  Pencil,
  Plus,
  Printer,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  DigdayaDatabase,
  Gender,
  GuruWaliCategory,
  GuruWaliLog,
  MenteeStudent,
} from '../../types/digdaya';
import { generateId } from '../../utils/storage';
import { useActionModal } from '../ActionModalProvider';
import { PrintReportHeader, PrintSignatureFooter } from '../PrintReportLayout';
import { exportGuruWaliReportPdf } from '../../utils/exportGuruWaliPdf';

interface GuruWaliModuleProps {
  db: DigdayaDatabase;
  onUpdateDb: (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => Promise<void>;
}

const GURU_WALI_CATEGORIES: GuruWaliCategory[] = [
  'Pembinaan Karakter',
  'Pembimbingan Akademik',
  'Problem Solving',
];

export function GuruWaliModule({ db, onUpdateDb }: GuruWaliModuleProps) {
  const { confirmAndExecute, showValidationAlert } = useActionModal();
  const [selectedMenteeId, setSelectedMenteeId] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Pantau' | 'Selesai'>('ALL');

  // Modal Tambah Siswa Binaan
  const [menteeModalOpen, setMenteeModalOpen] = useState(false);
  const [menteeMode, setMenteeMode] = useState<'from_class' | 'manual'>(
    db.students.length > 0 ? 'from_class' : 'manual'
  );
  const [pickedStudentId, setPickedStudentId] = useState(db.students[0]?.id || '');
  const [manualNis, setManualNis] = useState('');
  const [manualNama, setManualNama] = useState('');
  const [manualKelas, setManualKelas] = useState('');
  const [manualGender, setManualGender] = useState<Gender>('L');
  const [manualKontak, setManualKontak] = useState('');

  // Modal Tambah/Edit Jurnal Binaan
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<GuruWaliLog | null>(null);
  const [logMenteeId, setLogMenteeId] = useState('');
  const [logTanggal, setLogTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [logJenis, setLogJenis] = useState<GuruWaliCategory>('Pembinaan Karakter');
  const [logTopik, setLogTopik] = useState('');
  const [logLangkah, setLogLangkah] = useState('');
  const [logHasil, setLogHasil] = useState('');
  const [logStatus, setLogStatus] = useState<'Pantau' | 'Selesai'>('Pantau');

  const sortedMentees = useMemo(
    () => [...db.mentees].sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [db.mentees]
  );

  const availableStudentsToPick = useMemo(() => {
    const linkedIds = new Set(db.mentees.map((m) => m.linkedStudentId).filter(Boolean));
    return db.students
      .filter((s) => !linkedIds.has(s.id))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [db.students, db.mentees]);

  const filteredLogs = useMemo(() => {
    return db.guruWaliLogs
      .filter((l) => (selectedMenteeId === 'ALL' ? true : l.menteeId === selectedMenteeId))
      .filter((l) => (filterStatus === 'ALL' ? true : l.status === filterStatus))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.localeCompare(a.createdAt));
  }, [db.guruWaliLogs, selectedMenteeId, filterStatus]);

  const openAddMenteeModal = () => {
    setMenteeMode(availableStudentsToPick.length > 0 ? 'from_class' : 'manual');
    setPickedStudentId(availableStudentsToPick[0]?.id || '');
    setManualNis('');
    setManualNama('');
    setManualKelas('');
    setManualGender('L');
    setManualKontak('');
    setMenteeModalOpen(true);
  };

  const handleSubmitMentee = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();

    if (menteeMode === 'from_class') {
      const target = db.students.find((s) => s.id === pickedStudentId);
      if (!target) {
        showValidationAlert('Siswa Belum Dipilih', 'Pilih salah satu siswa dari daftar kelas.');
        return;
      }
      const clsName = db.classes.find((c) => c.id === target.classId)?.nama || '-';
      const newMentee: MenteeStudent = {
        id: generateId('binaan'),
        linkedStudentId: target.id,
        nis: target.nis,
        nama: target.nama,
        kelasLabel: clsName,
        jenisKelamin: target.jenisKelamin,
        kontak: target.kontak,
        createdAt: now,
      };
      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Penambahan Siswa Binaan',
        description: `Tambahkan "${target.nama}" (${clsName}) ke daftar siswa binaan Guru Wali?`,
        detailText: `Nama: ${target.nama} · Kelas: ${clsName}`,
        successMessage: `Siswa binaan "${target.nama}" berhasil ditambahkan.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            mentees: [...prev.mentees, newMentee],
          }));
          setMenteeModalOpen(false);
        },
      });
    } else {
      const namaTrim = manualNama.trim();
      const kelasTrim = manualKelas.trim();
      if (!namaTrim || !kelasTrim) {
        showValidationAlert(
          'Data Belum Lengkap',
          'Nama siswa binaan dan nama kelas wajib diisi.'
        );
        return;
      }
      const newMentee: MenteeStudent = {
        id: generateId('binaan'),
        nis: manualNis.trim(),
        nama: namaTrim,
        kelasLabel: kelasTrim,
        jenisKelamin: manualGender,
        kontak: manualKontak.trim(),
        createdAt: now,
      };
      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Penambahan Siswa Binaan',
        description: `Tambahkan "${namaTrim}" (${kelasTrim}) ke daftar siswa binaan Guru Wali?`,
        detailText: `Nama: ${namaTrim} · Kelas: ${kelasTrim}`,
        successMessage: `Siswa binaan "${namaTrim}" berhasil ditambahkan.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            mentees: [...prev.mentees, newMentee],
          }));
          setMenteeModalOpen(false);
        },
      });
    }
  };

  const handleDeleteMentee = (mentee: MenteeStudent) => {
    const relatedLogs = db.guruWaliLogs.filter((l) => l.menteeId === mentee.id).length;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Siswa Binaan',
      description: `Hapus "${mentee.nama}" dari daftar siswa binaan? ${
        relatedLogs > 0 ? `${relatedLogs} catatan pembinaannya juga akan dihapus.` : ''
      }`,
      detailText: `Siswa Binaan: ${mentee.nama} (${mentee.kelasLabel})`,
      successMessage: `Siswa binaan "${mentee.nama}" berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          mentees: prev.mentees.filter((m) => m.id !== mentee.id),
          guruWaliLogs: prev.guruWaliLogs.filter((l) => l.menteeId !== mentee.id),
        }));
        if (selectedMenteeId === mentee.id) {
          setSelectedMenteeId('ALL');
        }
      },
    });
  };

  const openNewLogModal = (preselectedId?: string) => {
    if (sortedMentees.length === 0) {
      showValidationAlert(
        'Belum Ada Siswa Binaan',
        'Silakan tambahkan siswa binaan terlebih dahulu sebelum mencatat pembinaan.'
      );
      return;
    }
    setEditingLog(null);
    setLogMenteeId(
      preselectedId ||
        (selectedMenteeId !== 'ALL' ? selectedMenteeId : sortedMentees[0].id)
    );
    setLogTanggal(new Date().toISOString().slice(0, 10));
    setLogJenis('Pembinaan Karakter');
    setLogTopik('');
    setLogLangkah('');
    setLogHasil('');
    setLogStatus('Pantau');
    setLogModalOpen(true);
  };

  const openEditLogModal = (log: GuruWaliLog) => {
    setEditingLog(log);
    setLogMenteeId(log.menteeId);
    setLogTanggal(log.tanggal);
    setLogJenis(log.jenis);
    setLogTopik(log.topik);
    setLogLangkah(log.langkahPembinaan);
    setLogHasil(log.hasil);
    setLogStatus(log.status);
    setLogModalOpen(true);
  };

  const handleSubmitLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logMenteeId || !logTopik.trim() || !logLangkah.trim()) {
      showValidationAlert(
        'Data Belum Lengkap',
        'Siswa binaan, topik/masalah, dan langkah pembinaan wajib diisi.'
      );
      return;
    }
    const menteeName =
      db.mentees.find((m) => m.id === logMenteeId)?.nama || 'Siswa Binaan';
    const now = new Date().toISOString();

    if (editingLog) {
      confirmAndExecute({
        actionType: 'edit',
        title: 'Konfirmasi Perubahan Jurnal Guru Wali',
        description: `Apakah Anda yakin ingin menyimpan perubahan catatan ${logJenis} untuk "${menteeName}"?`,
        detailText: `Tanggal: ${logTanggal} · Status: ${logStatus}`,
        successMessage: `Catatan pembinaan untuk "${menteeName}" berhasil diperbarui.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            guruWaliLogs: prev.guruWaliLogs.map((l) =>
              l.id === editingLog.id
                ? {
                    ...l,
                    menteeId: logMenteeId,
                    tanggal: logTanggal,
                    jenis: logJenis,
                    topik: logTopik.trim(),
                    langkahPembinaan: logLangkah.trim(),
                    hasil: logHasil.trim(),
                    status: logStatus,
                    updatedAt: now,
                  }
                : l
            ),
          }));
          setLogModalOpen(false);
        },
      });
    } else {
      const newId = generateId('gw');
      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Penambahan Jurnal Guru Wali',
        description: `Tambahkan catatan ${logJenis} untuk siswa binaan "${menteeName}"?`,
        detailText: `Tanggal: ${logTanggal} · Topik: ${logTopik.trim()}`,
        successMessage: `Catatan pembinaan untuk "${menteeName}" berhasil ditambahkan.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            guruWaliLogs: [
              ...prev.guruWaliLogs,
              {
                id: newId,
                menteeId: logMenteeId,
                tanggal: logTanggal,
                jenis: logJenis,
                topik: logTopik.trim(),
                langkahPembinaan: logLangkah.trim(),
                hasil: logHasil.trim(),
                status: logStatus,
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setLogModalOpen(false);
        },
      });
    }
  };

  const handleToggleLogStatus = (log: GuruWaliLog) => {
    const nextStatus = log.status === 'Pantau' ? 'Selesai' : 'Pantau';
    const menteeName = db.mentees.find((m) => m.id === log.menteeId)?.nama || 'Siswa Binaan';
    confirmAndExecute({
      actionType: 'edit',
      title: 'Konfirmasi Perubahan Status Pembinaan',
      description: `Ubah status pembinaan "${menteeName}" menjadi "${nextStatus}"?`,
      detailText: `${log.jenis} · ${log.topik}`,
      successMessage: `Status pembinaan "${menteeName}" berhasil diubah menjadi ${nextStatus}.`,
      onConfirm: async () => {
        const now = new Date().toISOString();
        await onUpdateDb((prev) => ({
          ...prev,
          guruWaliLogs: prev.guruWaliLogs.map((l) =>
            l.id === log.id ? { ...l, status: nextStatus, updatedAt: now } : l
          ),
        }));
      },
    });
  };

  const handleDeleteLog = (log: GuruWaliLog) => {
    const menteeName = db.mentees.find((m) => m.id === log.menteeId)?.nama || 'Siswa Binaan';
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Jurnal Guru Wali',
      description: `Hapus catatan ${log.jenis} milik "${menteeName}"?`,
      detailText: `Tanggal: ${log.tanggal} · ${log.topik}`,
      successMessage: `Catatan pembinaan untuk "${menteeName}" berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          guruWaliLogs: prev.guruWaliLogs.filter((l) => l.id !== log.id),
        }));
      },
    });
  };

  const handlePrintPdf = async () => {
    if (filteredLogs.length === 0) {
      showValidationAlert(
        'Belum Ada Catatan',
        'Belum ada jurnal pembinaan guru wali yang tersedia untuk dicetak pada filter saat ini.'
      );
      return;
    }

    const selectedMentee =
      selectedMenteeId === 'ALL'
        ? null
        : db.mentees.find((m) => m.id === selectedMenteeId) || null;
    const filterStatusLabel =
      filterStatus === 'ALL'
        ? 'Semua Status'
        : filterStatus === 'Pantau'
          ? 'Dalam Pemantauan'
          : 'Selesai';

    await exportGuruWaliReportPdf({
      settings: db.settings,
      logs: filteredLogs,
      mentees: db.mentees,
      selectedMentee,
      filterStatusLabel,
    });
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Guru Wali — Pendampingan Siswa Binaan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kontrol siswa binaan, catat pembinaan karakter/akademik, pembimbingan, dan problem solving.
          </p>
        </div>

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
            onClick={openAddMenteeModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Tambah Siswa Binaan
          </button>
          <button
            type="button"
            onClick={() => openNewLogModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Pembinaan
          </button>
        </div>
      </div>

      {/* Main Layout: Siswa Binaan List + Jurnal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daftar Siswa Binaan */}
        <div className="no-print lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3.5 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Siswa Binaan ({sortedMentees.length})
            </h2>
            {selectedMenteeId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedMenteeId('ALL')}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Tampilkan Semua
              </button>
            )}
          </div>

          {sortedMentees.length === 0 ? (
            <div className="p-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-900">
                Belum ada siswa binaan
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Tambahkan siswa binaan dari daftar kelas atau input manual siswa binaan.
              </p>
              <button
                type="button"
                onClick={openAddMenteeModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Tambah Siswa Binaan
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {sortedMentees.map((m) => {
                const isSelected = selectedMenteeId === m.id;
                const countLogs = db.guruWaliLogs.filter((l) => l.menteeId === m.id).length;
                return (
                  <div
                    key={m.id}
                    className={`p-4 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedMenteeId(isSelected ? 'ALL' : m.id)
                        }
                        className="flex-1 text-left min-w-0"
                      >
                        <p
                          className={`font-display text-sm font-semibold truncate ${
                            isSelected ? 'text-blue-800' : 'text-slate-900'
                          }`}
                        >
                          {m.nama}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Kelas {m.kelasLabel} · {m.jenisKelamin}
                          {m.nis ? ` · NIS ${m.nis}` : ''}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
                          {countLogs} catatan pembinaan
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openNewLogModal(m.id)}
                          title="Catat pembinaan"
                          className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-blue-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMentee(m)}
                          title="Hapus siswa binaan"
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Jurnal Pembinaan Guru Wali (Printable) */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 print-container">
          <PrintReportHeader
            settings={db.settings}
            reportTitle="LAPORAN PEMBINAAN & PROBLEM SOLVING GURU WALI"
            reportSubtitle={
              selectedMenteeId !== 'ALL'
                ? `Siswa Binaan: ${
                    db.mentees.find((m) => m.id === selectedMenteeId)?.nama || ''
                  }`
                : `Total Siswa Binaan: ${sortedMentees.length}`
            }
          />

          <div className="no-print mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Jurnal Pembinaan & Problem Solving ({filteredLogs.length})
              </h2>
              <p className="text-xs text-slate-500">
                {selectedMenteeId === 'ALL'
                  ? 'Menampilkan seluruh catatan siswa binaan'
                  : `Menampilkan catatan untuk ${
                      db.mentees.find((m) => m.id === selectedMenteeId)?.nama || ''
                    }`}
              </p>
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'Pantau' | 'Selesai')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="Pantau">Dalam Pemantauan</option>
              <option value="Selesai">Selesai</option>
            </select>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Belum ada jurnal pembinaan guru wali yang tersimpan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
                    <th className="py-2.5 px-3 border-r border-slate-200">Tanggal</th>
                    <th className="py-2.5 px-3 border-r border-slate-200">Siswa Binaan</th>
                    <th className="py-2.5 px-3 border-r border-slate-200">Kategori</th>
                    <th className="py-2.5 px-3 border-r border-slate-200">Topik / Kondisi</th>
                    <th className="py-2.5 px-3 border-r border-slate-200">
                      Langkah & Hasil
                    </th>
                    <th className="py-2.5 px-3 border-r border-slate-200">Status</th>
                    <th className="no-print py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredLogs.map((log) => {
                    const mentee = db.mentees.find((m) => m.id === log.menteeId);
                    return (
                      <tr key={log.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 border-r border-slate-200 font-mono tabular-nums whitespace-nowrap">
                          {log.tanggal}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <p className="font-medium text-slate-900">
                            {mentee?.nama || 'Terhapus'}
                          </p>
                          {mentee?.kelasLabel && (
                            <p className="text-[11px] text-slate-500">{mentee.kelasLabel}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-slate-700">
                          {log.jenis}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800">
                          {log.topik}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800">
                          <p>{log.langkahPembinaan}</p>
                          {log.hasil && (
                            <p className="mt-1 text-slate-600">Hasil: {log.hasil}</p>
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
                              onClick={() => handleToggleLogStatus(log)}
                              title="Ubah status Pantau/Selesai"
                              className="rounded p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditLogModal(log)}
                              title="Ubah jurnal"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(log)}
                              title="Hapus jurnal"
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

          <PrintSignatureFooter settings={db.settings} roleLabel="Guru Wali" />
        </div>
      </div>

      {/* Modal Tambah Siswa Binaan */}
      {menteeModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Tambah Siswa Binaan Guru Wali
            </h3>

            <div className="mt-4 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMenteeMode('from_class')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  menteeMode === 'from_class'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pilih dari Data Kelas
              </button>
              <button
                type="button"
                onClick={() => setMenteeMode('manual')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  menteeMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Input Siswa Lintas Kelas
              </button>
            </div>

            <form onSubmit={handleSubmitMentee} className="mt-4 space-y-4">
              {menteeMode === 'from_class' ? (
                availableStudentsToPick.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    Tidak ada siswa kelas yang tersisa untuk ditambahkan. Gunakan tab "Input Siswa Lintas Kelas" untuk menambahkan siswa binaan dari kelas lain.
                  </p>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Pilih Siswa
                    </label>
                    <select
                      value={pickedStudentId}
                      onChange={(e) => setPickedStudentId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      {availableStudentsToPick.map((st) => {
                        const cls = db.classes.find((c) => c.id === st.classId)?.nama || '-';
                        return (
                          <option key={st.id} value={st.id}>
                            {st.nama} — Kelas {cls}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Nama Lengkap <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={manualNama}
                        onChange={(e) => setManualNama(e.target.value)}
                        placeholder="Nama siswa binaan"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Kelas <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={manualKelas}
                        onChange={(e) => setManualKelas(e.target.value)}
                        placeholder="Contoh: XI-IPA 2"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">NIS</label>
                      <input
                        type="text"
                        value={manualNis}
                        onChange={(e) => setManualNis(e.target.value)}
                        placeholder="Opsional"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">L/P</label>
                      <select
                        value={manualGender}
                        onChange={(e) => setManualGender(e.target.value as Gender)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      >
                        <option value="L">Laki-laki</option>
                        <option value="P">Perempuan</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Kontak</label>
                      <input
                        type="text"
                        value={manualKontak}
                        onChange={(e) => setManualKontak(e.target.value)}
                        placeholder="Opsional"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMenteeModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Tambahkan Siswa Binaan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Jurnal Guru Wali */}
      {logModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingLog ? 'Ubah Jurnal Pembinaan Guru Wali' : 'Catat Pembinaan Siswa Binaan'}
            </h3>
            <form onSubmit={handleSubmitLog} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Siswa Binaan <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={logMenteeId}
                    onChange={(e) => setLogMenteeId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {sortedMentees.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nama} ({m.kelasLabel})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal</label>
                  <input
                    type="date"
                    value={logTanggal}
                    onChange={(e) => setLogTanggal(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kategori</label>
                  <select
                    value={logJenis}
                    onChange={(e) => setLogJenis(e.target.value as GuruWaliCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {GURU_WALI_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={logStatus}
                    onChange={(e) => setLogStatus(e.target.value as 'Pantau' | 'Selesai')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Pantau">Dalam Pemantauan</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Topik / Kondisi / Permasalahan <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={logTopik}
                  onChange={(e) => setLogTopik(e.target.value)}
                  placeholder="Tuliskan fokus pembinaan atau permasalahan siswa binaan..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Langkah Pembimbingan & Problem Solving <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={logLangkah}
                  onChange={(e) => setLogLangkah(e.target.value)}
                  placeholder="Tuliskan metode bimbingan atau solusi yang disepakati bersama siswa..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Hasil / Perkembangan
                </label>
                <input
                  type="text"
                  value={logHasil}
                  onChange={(e) => setLogHasil(e.target.value)}
                  placeholder="Opsional"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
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
