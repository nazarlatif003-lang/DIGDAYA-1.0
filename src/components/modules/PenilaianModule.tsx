import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Assessment,
  AssessmentCategory,
  DigdayaDatabase,
  GradeItem,
} from '../../types/digdaya';
import {
  exportAssessmentGradesPdf,
  exportClassGradesRecapPdf,
} from '../../utils/exportGradesPdf';
import { generateId } from '../../utils/storage';
import { useActionModal } from '../ActionModalProvider';
import { PrintReportHeader, PrintSignatureFooter } from '../PrintReportLayout';

interface PenilaianModuleProps {
  db: DigdayaDatabase;
  onUpdateDb: (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => Promise<void>;
}

const CATEGORIES: AssessmentCategory[] = [
  'Tugas',
  'Ulangan Harian',
  'PTS',
  'PAS',
  'Praktik',
  'Proyek',
  'Lainnya',
];

export function PenilaianModule({ db, onUpdateDb }: PenilaianModuleProps) {
  const { confirmAndExecute, showValidationAlert } = useActionModal();
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [viewMode, setViewMode] = useState<'list' | 'rekap'>('list');
  const [searchAssessment, setSearchAssessment] = useState('');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('');
  const [draftScores, setDraftScores] = useState<Record<string, GradeItem>>({});

  // Modal buat/ubah daftar nilai
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessmentMeta, setEditingAssessmentMeta] = useState<Assessment | null>(null);
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState<AssessmentCategory>('Tugas');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [kkm, setKkm] = useState('75');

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

  const classAssessments = useMemo(() => {
    const list = db.assessments
      .filter((a) => a.classId === activeClassId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.localeCompare(a.createdAt));
    const q = searchAssessment.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) => a.judul.toLowerCase().includes(q) || a.kategori.toLowerCase().includes(q)
    );
  }, [db.assessments, activeClassId, searchAssessment]);

  const activeAssessmentId = useMemo(() => {
    if (classAssessments.some((a) => a.id === selectedAssessmentId)) return selectedAssessmentId;
    return classAssessments[0]?.id || '';
  }, [classAssessments, selectedAssessmentId]);

  const activeAssessment = useMemo(
    () => classAssessments.find((a) => a.id === activeAssessmentId) || null,
    [classAssessments, activeAssessmentId]
  );

  useEffect(() => {
    if (!activeAssessment) {
      setDraftScores({});
      return;
    }
    const next: Record<string, GradeItem> = {};
    classStudents.forEach((st) => {
      next[st.id] = activeAssessment.scores[st.id] || { score: null, note: '' };
    });
    setDraftScores(next);
  }, [activeAssessment, classStudents]);

  const openNewAssessmentModal = () => {
    setEditingAssessmentMeta(null);
    setJudul('');
    setKategori('Tugas');
    setTanggal(new Date().toISOString().slice(0, 10));
    setKkm('75');
    setAssessmentModalOpen(true);
  };

  const openEditAssessmentMeta = (asmt: Assessment) => {
    setEditingAssessmentMeta(asmt);
    setJudul(asmt.judul);
    setKategori(asmt.kategori);
    setTanggal(asmt.tanggal);
    setKkm(String(asmt.kkm));
    setAssessmentModalOpen(true);
  };

  const handleSubmitAssessmentMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const judulTrim = judul.trim();
    const kkmNum = Number(kkm);
    if (!judulTrim) {
      showValidationAlert('Data Belum Lengkap', 'Judul daftar nilai wajib diisi.');
      return;
    }
    if (Number.isNaN(kkmNum) || kkmNum < 0 || kkmNum > 100) {
      showValidationAlert('KKM Tidak Valid', 'Nilai KKM/KKTP harus berada di rentang 0 sampai 100.');
      return;
    }

    const now = new Date().toISOString();
    if (editingAssessmentMeta) {
      confirmAndExecute({
        actionType: 'edit',
        title: 'Konfirmasi Perubahan Info Daftar Nilai',
        description: `Apakah Anda yakin ingin mengubah informasi daftar nilai "${editingAssessmentMeta.judul}"?`,
        detailText: `${judulTrim} · ${kategori} · KKM ${kkmNum}`,
        successMessage: `Informasi daftar nilai "${judulTrim}" berhasil diperbarui.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            assessments: prev.assessments.map((a) =>
              a.id === editingAssessmentMeta.id
                ? {
                    ...a,
                    judul: judulTrim,
                    kategori,
                    tanggal,
                    kkm: kkmNum,
                    updatedAt: now,
                  }
                : a
            ),
          }));
          setAssessmentModalOpen(false);
        },
      });
    } else {
      const newId = generateId('nli');
      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Pembuatan Daftar Nilai Baru',
        description: `Buat daftar nilai "${judulTrim}" untuk kelas ${activeClass.nama}?`,
        detailText: `Kategori: ${kategori} · Tanggal: ${tanggal} · KKM: ${kkmNum}`,
        successMessage: `Daftar nilai "${judulTrim}" berhasil dibuat untuk kelas ${activeClass.nama}.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            assessments: [
              ...prev.assessments,
              {
                id: newId,
                classId: activeClass.id,
                judul: judulTrim,
                kategori,
                tanggal,
                kkm: kkmNum,
                scores: {},
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setSelectedAssessmentId(newId);
          setAssessmentModalOpen(false);
        },
      });
    }
  };

  const handleDeleteAssessment = (asmt: Assessment) => {
    if (!activeClass) return;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Daftar Nilai',
      description: `Apakah Anda yakin ingin menghapus daftar nilai "${asmt.judul}" dari kelas ${activeClass.nama}?`,
      detailText: `Kategori: ${asmt.kategori} · Tanggal: ${asmt.tanggal}`,
      successMessage: `Daftar nilai "${asmt.judul}" berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          assessments: prev.assessments.filter((a) => a.id !== asmt.id),
        }));
      },
    });
  };

  const handleScoreChange = (studentId: string, rawVal: string) => {
    if (rawVal === '') {
      setDraftScores((prev) => ({
        ...prev,
        [studentId]: { score: null, note: prev[studentId]?.note || '' },
      }));
      return;
    }
    const num = Number(rawVal);
    if (Number.isNaN(num)) return;
    const clamped = Math.max(0, Math.min(100, num));
    setDraftScores((prev) => ({
      ...prev,
      [studentId]: { score: clamped, note: prev[studentId]?.note || '' },
    }));
  };

  const handleNoteChange = (studentId: string, note: string) => {
    setDraftScores((prev) => ({
      ...prev,
      [studentId]: { score: prev[studentId]?.score ?? null, note },
    }));
  };

  const handleSaveScores = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !activeAssessment) return;
    const filledCount = Object.values(draftScores).filter((item) => item.score !== null).length;
    const hadPreviousScores = Object.values(activeAssessment.scores).some((s) => s.score !== null);

    confirmAndExecute({
      actionType: hadPreviousScores ? 'edit' : 'add',
      title: hadPreviousScores ? 'Konfirmasi Simpan Revisi Nilai' : 'Konfirmasi Simpan Nilai Siswa',
      description: hadPreviousScores
        ? `Apakah Anda yakin ingin menyimpan revisi nilai pada "${activeAssessment.judul}" (kelas ${activeClass.nama})?`
        : `Apakah Anda yakin ingin menyimpan nilai siswa pada "${activeAssessment.judul}" (kelas ${activeClass.nama})?`,
      detailText: `${filledCount} dari ${classStudents.length} siswa telah terisi nilai.`,
      successMessage: hadPreviousScores
        ? `Revisi nilai pada "${activeAssessment.judul}" berhasil disimpan.`
        : `Nilai siswa pada "${activeAssessment.judul}" berhasil disimpan.`,
      onConfirm: async () => {
        const now = new Date().toISOString();
        await onUpdateDb((prev) => ({
          ...prev,
          assessments: prev.assessments.map((a) =>
            a.id === activeAssessment.id
              ? { ...a, scores: draftScores, updatedAt: now }
              : a
          ),
        }));
      },
    });
  };

  const rekapMatrix = useMemo(() => {
    const allClassAssessments = db.assessments
      .filter((a) => a.classId === activeClassId)
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    const rows = classStudents.map((st) => {
      let sum = 0;
      let count = 0;
      const cellValues = allClassAssessments.map((asmt) => {
        const val = asmt.scores[st.id]?.score ?? null;
        if (val !== null) {
          sum += val;
          count += 1;
        }
        return { assessmentId: asmt.id, score: val, kkm: asmt.kkm };
      });
      const avg = count > 0 ? Number((sum / count).toFixed(1)) : null;
      return { student: st, cellValues, avg };
    });

    return { assessments: allClassAssessments, rows };
  }, [db.assessments, activeClassId, classStudents]);

  const handlePrint = async () => {
    if (!activeClass) return;
    if (classStudents.length === 0 || rekapMatrix.assessments.length === 0) {
      showValidationAlert(
        'Belum Ada Data Rekap',
        'Pastikan kelas sudah memiliki siswa dan minimal satu daftar nilai sebelum mencetak rekap PDF.'
      );
      return;
    }
    await exportClassGradesRecapPdf({
      settings: db.settings,
      classRoom: activeClass,
      assessments: rekapMatrix.assessments,
      rows: rekapMatrix.rows,
    });
  };

  const handlePrintAssessmentPdf = async (asmt: Assessment) => {
    if (!activeClass) return;
    if (classStudents.length === 0) {
      showValidationAlert(
        'Belum Ada Siswa',
        'Kelas ini belum memiliki siswa untuk dicetak daftar nilainya.'
      );
      return;
    }
    await exportAssessmentGradesPdf({
      settings: db.settings,
      classRoom: activeClass,
      students: classStudents,
      assessment: asmt,
    });
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Penilaian & Revisi Nilai
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Nilai disusun sebagai daftar per kelas agar mudah dicari dan direvisi kapan saja.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar & Input Nilai
            </button>
            <button
              type="button"
              onClick={() => setViewMode('rekap')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'rekap'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rekap Nilai Kelas
            </button>
          </div>

          {activeClass && (
            <>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Rekap
              </button>
              <button
                type="button"
                onClick={openNewAssessmentModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat Daftar Nilai
              </button>
            </>
          )}
        </div>
      </div>

      {db.classes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
            <BookOpenCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            Belum Ada Data Kelas
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Silakan buat kelas dan tambahkan siswa terlebih dahulu pada menu Input Data Kelas.
          </p>
        </div>
      ) : (
        <>
          {/* Class Filter Bar */}
          <div className="no-print rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Pilih Kelas</label>
              <select
                value={activeClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setSelectedAssessmentId('');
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

            {viewMode === 'list' && (
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Cari Daftar Nilai untuk Revisi
                </label>
                <div className="relative mt-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchAssessment}
                    onChange={(e) => setSearchAssessment(e.target.value)}
                    placeholder="Cari judul penilaian (misal: UH 1, PTS, Tugas)..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {viewMode === 'list' && activeClass && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Assessment List per Class */}
              <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 px-4 py-3.5 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Daftar Nilai — {activeClass.nama}
                  </h2>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {classAssessments.length}
                  </span>
                </div>

                {classAssessments.length === 0 ? (
                  <div className="p-6 text-center">
                    <p className="text-sm font-medium text-slate-900">Belum ada daftar nilai</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Buat daftar nilai baru (Tugas, UH, PTS, PAS, dll) untuk kelas ini.
                    </p>
                    <button
                      type="button"
                      onClick={openNewAssessmentModal}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Buat Daftar Nilai
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {classAssessments.map((asmt) => {
                      const isSelected = asmt.id === activeAssessmentId;
                      const filled = Object.values(asmt.scores).filter(
                        (x) => x.score !== null
                      ).length;
                      return (
                        <div
                          key={asmt.id}
                          className={`p-4 transition-colors ${
                            isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedAssessmentId(asmt.id)}
                              className="flex-1 text-left min-w-0"
                            >
                              <p
                                className={`font-display text-sm font-semibold truncate ${
                                  isSelected ? 'text-blue-800' : 'text-slate-900'
                                }`}
                              >
                                {asmt.judul}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {asmt.kategori} · {asmt.tanggal} · KKM {asmt.kkm}
                              </p>
                              <p className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
                                {filled}/{classStudents.length} siswa dinilai
                              </p>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handlePrintAssessmentPdf(asmt)}
                                title="Cetak daftar nilai (.pdf)"
                                className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-blue-700"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditAssessmentMeta(asmt)}
                                title="Ubah judul/KKM"
                                className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAssessment(asmt)}
                                title="Hapus daftar nilai"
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

              {/* Right Grade Input & Revision Table */}
              <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {!activeAssessment ? (
                  <div className="p-10 text-center">
                    <p className="font-display text-base font-semibold text-slate-900">
                      Pilih Daftar Nilai
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Pilih daftar nilai di sebelah kiri untuk menginput atau merevisi nilai siswa.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSaveScores}>
                    <div className="border-b border-slate-200 p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          {activeAssessment.judul} — {activeClass.nama}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {activeAssessment.kategori} · Tanggal: {activeAssessment.tanggal} · KKM:{' '}
                          {activeAssessment.kkm}
                        </p>
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan / Revisi Nilai
                      </button>
                    </div>

                    {classStudents.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-600">
                        Belum ada siswa pada kelas {activeClass.nama}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                              <th className="py-2.5 px-4 w-12">No</th>
                              <th className="py-2.5 px-4">Nama Siswa</th>
                              <th className="py-2.5 px-4 w-32">Nilai (0–100)</th>
                              <th className="py-2.5 px-4 w-32">Keterangan KKM</th>
                              <th className="py-2.5 px-4">Catatan Guru</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-sm">
                            {classStudents.map((st, idx) => {
                              const entry = draftScores[st.id] || { score: null, note: '' };
                              const hasScore = entry.score !== null;
                              const isPass = hasScore && (entry.score as number) >= activeAssessment.kkm;
                              return (
                                <tr key={st.id} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <p className="font-medium text-slate-900">{st.nama}</p>
                                    {st.nis && (
                                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                                        {st.nis}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step="0.1"
                                      value={entry.score === null ? '' : entry.score}
                                      onChange={(e) => handleScoreChange(st.id, e.target.value)}
                                      placeholder="-"
                                      className="w-24 rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                                    />
                                  </td>
                                  <td className="py-2.5 px-4 text-xs font-medium">
                                    {!hasScore ? (
                                      <span className="text-slate-400">Belum diisi</span>
                                    ) : isPass ? (
                                      <span className="text-emerald-700">Tuntas</span>
                                    ) : (
                                      <span className="text-red-700">Perlu Remidi</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <input
                                      type="text"
                                      value={entry.note}
                                      onChange={(e) => handleNoteChange(st.id, e.target.value)}
                                      placeholder="Catatan revisi/remidi"
                                      className="w-full min-w-[160px] rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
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
              </div>
            </div>
          )}

          {viewMode === 'rekap' && activeClass && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 print-container">
              <PrintReportHeader
                settings={db.settings}
                reportTitle={`REKAPITULASI NILAI SISWA — KELAS ${activeClass.nama}`}
                reportSubtitle={[
                  activeClass.mataPelajaran ? `Mata Pelajaran: ${activeClass.mataPelajaran}` : '',
                  activeClass.tahunAjaran ? `Tahun Ajaran: ${activeClass.tahunAjaran}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />

              <div className="no-print mb-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Rekapitulasi Nilai — {activeClass.nama}
                </h2>
                <p className="text-xs text-slate-500">
                  Gabungan seluruh komponen penilaian pada kelas {activeClass.nama}
                </p>
              </div>

              {classStudents.length === 0 || rekapMatrix.assessments.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Belum ada data penilaian yang dapat direkap pada kelas ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
                        <th className="py-2 px-3 border-r border-slate-200 w-10">No</th>
                        <th className="py-2 px-3 border-r border-slate-200">Nama Siswa</th>
                        {rekapMatrix.assessments.map((a) => (
                          <th
                            key={a.id}
                            className="py-2 px-3 border-r border-slate-200 text-center min-w-[80px]"
                          >
                            <div>{a.judul}</div>
                            <div className="font-normal text-[10px] text-slate-500">
                              KKM {a.kkm}
                            </div>
                          </th>
                        ))}
                        <th className="py-2 px-3 text-right">Rata-rata</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {rekapMatrix.rows.map((row, idx) => (
                        <tr key={row.student.id}>
                          <td className="py-2 px-3 border-r border-slate-200 font-mono tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-900">
                            {row.student.nama}
                          </td>
                          {row.cellValues.map((c) => (
                            <td
                              key={c.assessmentId}
                              className={`py-2 px-3 border-r border-slate-200 text-center font-mono tabular-nums ${
                                c.score !== null && c.score < c.kkm
                                  ? 'text-red-700 font-semibold'
                                  : 'text-slate-800'
                              }`}
                            >
                              {c.score !== null ? c.score : '-'}
                            </td>
                          ))}
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {row.avg !== null ? row.avg : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <PrintSignatureFooter settings={db.settings} />
            </div>
          )}
        </>
      )}

      {/* Modal Buat/Ubah Daftar Nilai */}
      {assessmentModalOpen && activeClass && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingAssessmentMeta
                ? 'Ubah Info Daftar Nilai'
                : `Buat Daftar Nilai — ${activeClass.nama}`}
            </h3>
            <form onSubmit={handleSubmitAssessmentMeta} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Judul Daftar Nilai <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Ulangan Harian 1 - Bab Aljabar"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kategori</label>
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value as AssessmentCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">KKM / KKTP</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kkm}
                    onChange={(e) => setKkm(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Tanggal</label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAssessmentModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  {editingAssessmentMeta ? 'Simpan Perubahan' : 'Buat Daftar Nilai'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
