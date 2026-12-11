import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { ClassRoom, DigdayaDatabase, Gender, Student } from '../../types/digdaya';
import { generateId } from '../../utils/storage';
import { useActionModal } from '../ActionModalProvider';

interface InputDataKelasProps {
  db: DigdayaDatabase;
  onUpdateDb: (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => Promise<void>;
}

export function InputDataKelas({ db, onUpdateDb }: InputDataKelasProps) {
  const { confirmAndExecute, showValidationAlert } = useActionModal();
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state untuk form kelas
  const [classFormOpen, setClassFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [classNama, setClassNama] = useState('');
  const [classTingkat, setClassTingkat] = useState('');
  const [classMapel, setClassMapel] = useState('');
  const [classTahun, setClassTahun] = useState('');
  const [classKet, setClassKet] = useState('');

  // Modal state untuk form siswa tunggal
  const [studentFormOpen, setStudentFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentNis, setStudentNis] = useState('');
  const [studentNama, setStudentNama] = useState('');
  const [studentGender, setStudentGender] = useState<Gender>('L');
  const [studentKontak, setStudentKontak] = useState('');
  const [studentCatatan, setStudentCatatan] = useState('');

  // Modal state untuk upload file Excel siswa
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelRows, setExcelRows] = useState<
    Array<{ nis: string; nama: string; jenisKelamin: Gender; kontak: string; catatan: string }>
  >([]);
  const [excelAutoSort, setExcelAutoSort] = useState(true);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const activeClassId = useMemo(() => {
    if (db.classes.some((c) => c.id === selectedClassId)) {
      return selectedClassId;
    }
    return db.classes[0]?.id || '';
  }, [db.classes, selectedClassId]);

  const activeClass = useMemo(
    () => db.classes.find((c) => c.id === activeClassId) || null,
    [db.classes, activeClassId]
  );

  const classStudents = useMemo(() => {
    const list = db.students
      .filter((s) => s.classId === activeClassId)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.nama.localeCompare(b.nama, 'id'));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) => s.nama.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q)
    );
  }, [db.students, activeClassId, searchQuery]);

  const openNewClassForm = () => {
    setEditingClass(null);
    setClassNama('');
    setClassTingkat('');
    setClassMapel(db.settings.mataPelajaran || '');
    setClassTahun(db.settings.tahunAjaranAktif || '');
    setClassKet('');
    setClassFormOpen(true);
  };

  const openEditClassForm = (cls: ClassRoom) => {
    setEditingClass(cls);
    setClassNama(cls.nama);
    setClassTingkat(cls.tingkat);
    setClassMapel(cls.mataPelajaran);
    setClassTahun(cls.tahunAjaran);
    setClassKet(cls.keterangan);
    setClassFormOpen(true);
  };

  const handleSubmitClassForm = (e: React.FormEvent) => {
    e.preventDefault();
    const namaTrim = classNama.trim();
    if (!namaTrim) {
      showValidationAlert('Data Belum Lengkap', 'Nama kelas wajib diisi.');
      return;
    }

    const now = new Date().toISOString();
    if (editingClass) {
      confirmAndExecute({
        actionType: 'edit',
        title: 'Konfirmasi Perubahan Data Kelas',
        description: `Apakah Anda yakin ingin menyimpan perubahan pada kelas "${editingClass.nama}"?`,
        detailText: `Nama baru: ${namaTrim}${classMapel.trim() ? ` · Mapel: ${classMapel.trim()}` : ''}`,
        successMessage: `Data kelas "${namaTrim}" berhasil diperbarui dan disinkronkan.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            classes: prev.classes.map((c) =>
              c.id === editingClass.id
                ? {
                    ...c,
                    nama: namaTrim,
                    tingkat: classTingkat.trim(),
                    mataPelajaran: classMapel.trim(),
                    tahunAjaran: classTahun.trim(),
                    keterangan: classKet.trim(),
                    updatedAt: now,
                  }
                : c
            ),
          }));
          setClassFormOpen(false);
        },
      });
    } else {
      const newId = generateId('cls');
      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Penambahan Kelas Baru',
        description: `Apakah Anda yakin ingin menambahkan kelas baru "${namaTrim}"?`,
        detailText: classMapel.trim()
          ? `Mata Pelajaran: ${classMapel.trim()}`
          : 'Kelas akan tersedia di Absensi, Penilaian, dan Wali Kelas.',
        successMessage: `Kelas "${namaTrim}" berhasil ditambahkan dan siap diisi data siswa.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            classes: [
              ...prev.classes,
              {
                id: newId,
                nama: namaTrim,
                tingkat: classTingkat.trim(),
                mataPelajaran: classMapel.trim(),
                tahunAjaran: classTahun.trim(),
                keterangan: classKet.trim(),
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setSelectedClassId(newId);
          setClassFormOpen(false);
        },
      });
    }
  };

  const handleDeleteClass = (cls: ClassRoom) => {
    const countStudents = db.students.filter((s) => s.classId === cls.id).length;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Kelas',
      description: `Menghapus kelas "${cls.nama}" juga akan menghapus ${countStudents} data siswa, rekaman absensi, penilaian, dan catatan wali kelas pada kelas ini.`,
      detailText: `Kelas: ${cls.nama} (${countStudents} siswa)`,
      successMessage: `Kelas "${cls.nama}" beserta data terkaitnya berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          classes: prev.classes.filter((c) => c.id !== cls.id),
          students: prev.students.filter((s) => s.classId !== cls.id),
          attendanceSessions: prev.attendanceSessions.filter((a) => a.classId !== cls.id),
          assessments: prev.assessments.filter((as) => as.classId !== cls.id),
          waliKelasLogs: prev.waliKelasLogs.filter((w) => w.classId !== cls.id),
        }));
      },
    });
  };

  const openNewStudentForm = () => {
    if (!activeClass) return;
    setEditingStudent(null);
    setStudentNis('');
    setStudentNama('');
    setStudentGender('L');
    setStudentKontak('');
    setStudentCatatan('');
    setStudentFormOpen(true);
  };

  const openEditStudentForm = (st: Student) => {
    setEditingStudent(st);
    setStudentNis(st.nis);
    setStudentNama(st.nama);
    setStudentGender(st.jenisKelamin);
    setStudentKontak(st.kontak);
    setStudentCatatan(st.catatan);
    setStudentFormOpen(true);
  };

  const handleSubmitStudentForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const namaTrim = studentNama.trim();
    if (!namaTrim) {
      showValidationAlert('Data Belum Lengkap', 'Nama lengkap siswa wajib diisi.');
      return;
    }

    const now = new Date().toISOString();
    if (editingStudent) {
      confirmAndExecute({
        actionType: 'edit',
        title: 'Konfirmasi Perubahan Data Siswa',
        description: `Apakah Anda yakin ingin mengubah data siswa "${editingStudent.nama}"?`,
        detailText: `Nama: ${namaTrim} · NIS: ${studentNis.trim() || '-'} · Kelas: ${activeClass.nama}`,
        successMessage: `Data siswa "${namaTrim}" berhasil diperbarui di kelas ${activeClass.nama}.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            students: prev.students.map((s) =>
              s.id === editingStudent.id
                ? {
                    ...s,
                    nis: studentNis.trim(),
                    nama: namaTrim,
                    jenisKelamin: studentGender,
                    kontak: studentKontak.trim(),
                    catatan: studentCatatan.trim(),
                    updatedAt: now,
                  }
                : s
            ),
            // Sinkronkan nama siswa binaan jika tertaut ke siswa ini
            mentees: prev.mentees.map((m) =>
              m.linkedStudentId === editingStudent.id
                ? {
                    ...m,
                    nama: namaTrim,
                    nis: studentNis.trim(),
                    jenisKelamin: studentGender,
                    kontak: studentKontak.trim(),
                  }
                : m
            ),
          }));
          setStudentFormOpen(false);
        },
      });
    } else {
      const existingInClass = db.students.filter((s) => s.classId === activeClass.id);
      const nextOrder =
        existingInClass.length > 0
          ? Math.max(...existingInClass.map((s) => s.orderIndex)) + 1
          : 0;
      const newStudentId = generateId('std');

      confirmAndExecute({
        actionType: 'add',
        title: 'Konfirmasi Penambahan Siswa',
        description: `Apakah Anda yakin ingin menambahkan siswa "${namaTrim}" ke kelas ${activeClass.nama}?`,
        detailText: `Nama: ${namaTrim} · NIS: ${studentNis.trim() || '-'} · Jenis Kelamin: ${
          studentGender === 'L' ? 'Laki-laki' : 'Perempuan'
        }`,
        successMessage: `Siswa "${namaTrim}" berhasil ditambahkan ke kelas ${activeClass.nama}.`,
        onConfirm: async () => {
          await onUpdateDb((prev) => ({
            ...prev,
            students: [
              ...prev.students,
              {
                id: newStudentId,
                classId: activeClass.id,
                nis: studentNis.trim(),
                nama: namaTrim,
                jenisKelamin: studentGender,
                kontak: studentKontak.trim(),
                catatan: studentCatatan.trim(),
                orderIndex: nextOrder,
                createdAt: now,
                updatedAt: now,
              },
            ],
          }));
          setStudentFormOpen(false);
        },
      });
    }
  };

  const handleDownloadExcelTemplate = () => {
    if (!activeClass) return;
    const headers = [
      'NIS / NISN',
      'Nama Lengkap',
      'Jenis Kelamin (L/P)',
      'Kontak',
      'Catatan',
    ];
    const worksheet = XLSX.utils.aoa_to_sheet([headers]);
    worksheet['!cols'] = [
      { wch: 18 },
      { wch: 32 },
      { wch: 22 },
      { wch: 20 },
      { wch: 28 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Siswa');
    const safeClassName = activeClass.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');
    XLSX.writeFile(workbook, `Format_Siswa_${safeClassName}.xlsx`);
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        showValidationAlert('File Kosong', 'Sheet pada file Excel tidak ditemukan.');
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
      });

      const nonEmptyRows = rawRows.filter((row) =>
        Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
      );

      if (nonEmptyRows.length === 0) {
        showValidationAlert('Data Excel Kosong', 'Tidak ada baris data pada file Excel yang dipilih.');
        return;
      }

      const firstRowTexts = nonEmptyRows[0].map((c) => String(c ?? '').trim().toLowerCase());
      const hasHeader = firstRowTexts.some(
        (h) =>
          h.includes('nama') ||
          h.includes('nis') ||
          h.includes('kelamin') ||
          h === 'l/p' ||
          h === 'jk'
      );

      let colNis = 0;
      let colNama = 1;
      let colGender = 2;
      let colKontak = 3;
      let colCatatan = 4;

      if (hasHeader) {
        const idxNis = firstRowTexts.findIndex((h) => h.includes('nis'));
        const idxNama = firstRowTexts.findIndex((h) => h.includes('nama'));
        const idxGender = firstRowTexts.findIndex(
          (h) => h.includes('kelamin') || h === 'l/p' || h === 'jk' || h.includes('gender')
        );
        const idxKontak = firstRowTexts.findIndex(
          (h) => h.includes('kontak') || h.includes('hp') || h.includes('telp') || h.includes('wa')
        );
        const idxCatatan = firstRowTexts.findIndex((h) => h.includes('catatan') || h.includes('ket'));

        if (idxNis !== -1) colNis = idxNis;
        if (idxNama !== -1) colNama = idxNama;
        if (idxGender !== -1) colGender = idxGender;
        if (idxKontak !== -1) colKontak = idxKontak;
        if (idxCatatan !== -1) colCatatan = idxCatatan;
      }

      const dataRows = hasHeader ? nonEmptyRows.slice(1) : nonEmptyRows;
      const parsed = dataRows
        .map((row) => {
          const nisVal = String(row[colNis] ?? '').trim();
          let namaVal = String(row[colNama] ?? '').trim();
          // Jika file hanya mengisi kolom pertama berisi nama tanpa NIS
          if (!namaVal && nisVal && !hasHeader) {
            namaVal = nisVal;
          }
          const gRaw = String(row[colGender] ?? '').trim().toUpperCase();
          const jenisKelamin: Gender =
            gRaw.startsWith('P') || gRaw.includes('WANITA') ? 'P' : 'L';
          const kontakVal = String(row[colKontak] ?? '').trim();
          const catatanVal = String(row[colCatatan] ?? '').trim();
          return {
            nis: namaVal === nisVal && !hasHeader ? '' : nisVal,
            nama: namaVal,
            jenisKelamin,
            kontak: kontakVal,
            catatan: catatanVal,
          };
        })
        .filter((item) => item.nama !== '');

      if (parsed.length === 0) {
        showValidationAlert(
          'Data Siswa Tidak Ditemukan',
          'Pastikan kolom "Nama Lengkap" pada file Excel sudah terisi data siswa.'
        );
        return;
      }

      setExcelFileName(file.name);
      setExcelRows(parsed);
    } catch {
      showValidationAlert(
        'Gagal Membaca File Excel',
        'Pastikan file yang diunggah berformat Excel (.xlsx atau .xls) yang valid.'
      );
    }
  };

  const handleConfirmExcelImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    if (excelRows.length === 0) {
      showValidationAlert(
        'Belum Ada File Excel',
        'Silakan pilih file Excel (.xlsx / .xls) yang berisi data siswa terlebih dahulu.'
      );
      return;
    }

    confirmAndExecute({
      actionType: 'add',
      title: 'Konfirmasi Impor Data Siswa dari Excel',
      description: `Anda akan menambahkan ${excelRows.length} siswa baru dari file "${excelFileName}" ke kelas ${activeClass.nama}.`,
      detailText: excelAutoSort
        ? `Total: ${excelRows.length} siswa · Otomatis diurutkan sesuai abjad (A–Z)`
        : `Total: ${excelRows.length} siswa`,
      successMessage: `${excelRows.length} siswa dari Excel berhasil ditambahkan ke kelas ${activeClass.nama}.`,
      onConfirm: async () => {
        const now = new Date().toISOString();
        await onUpdateDb((prev) => {
          const existing = prev.students.filter((s) => s.classId === activeClass.id);
          const others = prev.students.filter((s) => s.classId !== activeClass.id);

          const added: Student[] = excelRows.map((item, idx) => ({
            id: generateId('std'),
            classId: activeClass.id,
            nis: item.nis,
            nama: item.nama,
            jenisKelamin: item.jenisKelamin,
            kontak: item.kontak,
            catatan: item.catatan,
            orderIndex: existing.length + idx,
            createdAt: now,
            updatedAt: now,
          }));

          let combined = [...existing, ...added];
          if (excelAutoSort) {
            combined = combined
              .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
              .map((s, idx) => ({ ...s, orderIndex: idx }));
          }

          return {
            ...prev,
            students: [...others, ...combined],
          };
        });
        setExcelFileName('');
        setExcelRows([]);
        setExcelModalOpen(false);
      },
    });
  };

  const handleSortStudents = (direction: 'asc' | 'desc') => {
    if (!activeClass) return;
    const total = db.students.filter((s) => s.classId === activeClass.id).length;
    if (total < 2) {
      showValidationAlert(
        'Belum Dapat Diurutkan',
        'Minimal diperlukan 2 siswa di dalam kelas untuk mengurutkan daftar.'
      );
      return;
    }

    confirmAndExecute({
      actionType: 'edit',
      title: 'Konfirmasi Pengurutan Abjad Siswa',
      description: `Urutkan ${total} siswa di kelas ${activeClass.nama} sesuai abjad (${
        direction === 'asc' ? 'A sampai Z' : 'Z sampai A'
      })? Urutan ini juga akan diterapkan pada Absensi dan Penilaian.`,
      detailText: `Kelas: ${activeClass.nama} · Metode: ${
        direction === 'asc' ? 'Abjad A → Z' : 'Abjad Z → A'
      }`,
      successMessage: `Daftar siswa kelas ${activeClass.nama} berhasil diurutkan sesuai abjad dan disinkronkan.`,
      onConfirm: async () => {
        const now = new Date().toISOString();
        await onUpdateDb((prev) => {
          const inClass = prev.students
            .filter((s) => s.classId === activeClass.id)
            .sort((a, b) =>
              direction === 'asc'
                ? a.nama.localeCompare(b.nama, 'id')
                : b.nama.localeCompare(a.nama, 'id')
            )
            .map((s, idx) => ({ ...s, orderIndex: idx, updatedAt: now }));
          const others = prev.students.filter((s) => s.classId !== activeClass.id);
          return {
            ...prev,
            students: [...others, ...inClass],
          };
        });
      },
    });
  };

  const handleDeleteStudent = (st: Student) => {
    if (!activeClass) return;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Siswa',
      description: `Apakah Anda yakin ingin menghapus siswa "${st.nama}" dari kelas ${activeClass.nama}?`,
      detailText: `Nama: ${st.nama} · NIS: ${st.nis || '-'}`,
      successMessage: `Siswa "${st.nama}" berhasil dihapus dari kelas ${activeClass.nama}.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          students: prev.students.filter((s) => s.id !== st.id),
          waliKelasLogs: prev.waliKelasLogs.filter((w) => w.studentId !== st.id),
        }));
      },
    });
  };

  const handleToggleWaliKelas = (cls: ClassRoom) => {
    const nextValue = !cls.isWaliKelas;
    const now = new Date().toISOString();
    confirmAndExecute({
      actionType: 'edit',
      title: 'Konfirmasi Status Wali Kelas',
      description: nextValue
        ? `Tandai kelas "${cls.nama}" sebagai bagian dari wali kelas Anda?`
        : `Hapus tanda wali kelas dari kelas "${cls.nama}"?`,
      detailText: `Kelas: ${cls.nama}`,
      successMessage: nextValue
        ? `Kelas "${cls.nama}" berhasil ditandai sebagai bagian dari wali kelas.`
        : `Tanda wali kelas pada "${cls.nama}" berhasil dihapus.`,
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          classes: prev.classes.map((c) =>
            c.id === cls.id ? { ...c, isWaliKelas: nextValue, updatedAt: now } : c
          ),
        }));
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Input Data Kelas & Siswa
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola daftar kelas, data siswa, dan pengurutan abjad yang tersinkron ke seluruh fitur.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewClassForm}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Buat Kelas Baru
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Class Selector Panel */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3.5 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Daftar Kelas ({db.classes.length})
            </h2>
          </div>

          {db.classes.length === 0 ? (
            <div className="p-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                <Users className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-900">Belum ada kelas</p>
              <p className="mt-1 text-xs text-slate-500">
                Buat kelas baru untuk mulai menginput data siswa.
              </p>
              <button
                type="button"
                onClick={openNewClassForm}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Kelas
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {db.classes.map((cls) => {
                const count = db.students.filter((s) => s.classId === cls.id).length;
                const isSelected = cls.id === activeClassId;
                return (
                  <div
                    key={cls.id}
                    className={`p-4 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedClassId(cls.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <p
                          className={`font-display text-sm font-semibold truncate ${
                            isSelected ? 'text-blue-800' : 'text-slate-900'
                          }`}
                        >
                          {cls.nama}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 truncate">
                          {[cls.tingkat, cls.mataPelajaran, cls.tahunAjaran]
                            .filter(Boolean)
                            .join(' · ') || 'Tanpa keterangan tambahan'}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
                          {count} siswa terdaftar
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditClassForm(cls)}
                          title="Ubah kelas"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClass(cls)}
                          title="Hapus kelas"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-200/70">
                      <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(cls.isWaliKelas)}
                          onChange={() => handleToggleWaliKelas(cls)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                        />
                        <span
                          className={
                            cls.isWaliKelas
                              ? 'font-semibold text-blue-800'
                              : 'text-slate-600'
                          }
                        >
                          Bagian dari wali kelas
                        </span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Students Panel */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {!activeClass ? (
            <div className="p-10 text-center">
              <p className="font-display text-base font-semibold text-slate-900">
                Pilih atau Buat Kelas Terlebih Dahulu
              </p>
              <p className="mt-1.5 text-sm text-slate-600">
                Daftar siswa akan muncul di sini setelah Anda memilih salah satu kelas.
              </p>
            </div>
          ) : (
            <>
              <div className="border-b border-slate-200 p-4 sm:p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Daftar Siswa — {activeClass.nama}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {[activeClass.mataPelajaran, activeClass.tahunAjaran, activeClass.keterangan]
                        .filter(Boolean)
                        .join(' · ') || 'Data siswa tersinkron otomatis ke Absensi, Penilaian, dan Wali Kelas'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleDownloadExcelTemplate}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-700" />
                      Download Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExcelFileName('');
                        setExcelRows([]);
                        setExcelModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5 text-blue-700" />
                      Upload Excel
                    </button>
                    <button
                      type="button"
                      onClick={openNewStudentForm}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Tambah Siswa
                    </button>
                  </div>
                </div>

                {/* Search & Alphabetical Sort Bar */}
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama atau NIS siswa..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSortStudents('asc')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ArrowDownAZ className="h-3.5 w-3.5 text-blue-700" />
                      Urutkan Abjad A–Z
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSortStudents('desc')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ArrowUpZA className="h-3.5 w-3.5 text-slate-600" />
                      Z–A
                    </button>
                  </div>
                </div>
              </div>

              {classStudents.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    {searchQuery.trim()
                      ? 'Tidak ada siswa yang cocok dengan pencarian.'
                      : `Belum ada data siswa di kelas ${activeClass.nama}.`}
                  </p>
                  {!searchQuery.trim() && (
                    <p className="mt-1 text-xs text-slate-500">
                      Gunakan tombol "Tambah Siswa" atau "Tambah Banyak" untuk menyalin daftar nama siswa.
                    </p>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4 w-12">No</th>
                        <th className="py-2.5 px-4">NIS / NISN</th>
                        <th className="py-2.5 px-4">Nama Lengkap</th>
                        <th className="py-2.5 px-4 w-20">L/P</th>
                        <th className="py-2.5 px-4">Kontak / Catatan</th>
                        <th className="py-2.5 px-4 text-right w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {classStudents.map((st, idx) => (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                            {st.nis || '-'}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{st.nama}</td>
                          <td className="py-2.5 px-4 text-xs text-slate-700">{st.jenisKelamin}</td>
                          <td className="py-2.5 px-4 text-xs text-slate-600">
                            {[st.kontak, st.catatan].filter(Boolean).join(' · ') || '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditStudentForm(st)}
                                title="Ubah data siswa"
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStudent(st)}
                                title="Hapus siswa"
                                className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal Form Kelas */}
      {classFormOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingClass ? 'Ubah Data Kelas' : 'Buat Kelas Baru'}
            </h3>
            <form onSubmit={handleSubmitClassForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nama Kelas <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={classNama}
                    onChange={(e) => setClassNama(e.target.value)}
                    placeholder="Contoh: X-A atau VII-1"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tingkat / Fase
                  </label>
                  <select
                    value={classTingkat}
                    onChange={(e) => setClassTingkat(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">-- Pilih Tingkat --</option>
                    <option value="Kelas X">Kelas X</option>
                    <option value="Kelas XI">Kelas XI</option>
                    <option value="Kelas XII">Kelas XII</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    value={classMapel}
                    onChange={(e) => setClassMapel(e.target.value)}
                    placeholder="Contoh: Matematika"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tahun Ajaran
                  </label>
                  <input
                    type="text"
                    value={classTahun}
                    onChange={(e) => setClassTahun(e.target.value)}
                    placeholder="Contoh: 2026/2027"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Keterangan Tambahan
                </label>
                <input
                  type="text"
                  value={classKet}
                  onChange={(e) => setClassKet(e.target.value)}
                  placeholder="Opsional (misal: Kelas Unggulan / Ruang 04)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setClassFormOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  {editingClass ? 'Simpan Perubahan' : 'Tambahkan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Form Siswa Tunggal */}
      {studentFormOpen && activeClass && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingStudent
                ? `Ubah Data Siswa (${activeClass.nama})`
                : `Tambah Siswa ke ${activeClass.nama}`}
            </h3>
            <form onSubmit={handleSubmitStudentForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">NIS / NISN</label>
                  <input
                    type="text"
                    value={studentNis}
                    onChange={(e) => setStudentNis(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Jenis Kelamin
                  </label>
                  <select
                    value={studentGender}
                    onChange={(e) => setStudentGender(e.target.value as Gender)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Lengkap Siswa <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={studentNama}
                  onChange={(e) => setStudentNama(e.target.value)}
                  placeholder="Masukkan nama lengkap siswa"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kontak Siswa / Orang Tua
                  </label>
                  <input
                    type="text"
                    value={studentKontak}
                    onChange={(e) => setStudentKontak(e.target.value)}
                    placeholder="Opsional (No. HP/WA)"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Catatan</label>
                  <input
                    type="text"
                    value={studentCatatan}
                    onChange={(e) => setStudentCatatan(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStudentFormOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  {editingStudent ? 'Simpan Perubahan' : 'Tambahkan Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Upload File Excel Siswa */}
      {excelModalOpen && activeClass && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Upload Data Siswa via Excel — {activeClass.nama}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Gunakan file Excel dengan pemisah antar data per kolom (Kolom A: NIS / NISN, Kolom B: Nama Lengkap, Kolom C: Jenis Kelamin L/P, Kolom D: Kontak, Kolom E: Catatan).
            </p>

            <form onSubmit={handleConfirmExcelImport} className="mt-4 space-y-4">
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-emerald-700">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {excelFileName || 'Belum ada file Excel dipilih'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {excelRows.length > 0
                        ? `${excelRows.length} data siswa siap diimpor`
                        : 'Format didukung: .xlsx atau .xls'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadExcelTemplate}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-700" />
                    Download Format
                  </button>
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    onChange={handleExcelFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Pilih File Excel
                  </button>
                </div>
              </div>

              {excelRows.length > 0 && (
                <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="py-2 px-3 w-10">No</th>
                        <th className="py-2 px-3">NIS / NISN</th>
                        <th className="py-2 px-3">Nama Lengkap</th>
                        <th className="py-2 px-3 w-14">L/P</th>
                        <th className="py-2 px-3">Kontak</th>
                        <th className="py-2 px-3">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {excelRows.map((row, idx) => (
                        <tr key={`${row.nama}-${idx}`}>
                          <td className="py-1.5 px-3 font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-slate-700 tabular-nums">
                            {row.nis || '-'}
                          </td>
                          <td className="py-1.5 px-3 font-medium text-slate-900">
                            {row.nama}
                          </td>
                          <td className="py-1.5 px-3 text-slate-700">{row.jenisKelamin}</td>
                          <td className="py-1.5 px-3 text-slate-600">{row.kontak || '-'}</td>
                          <td className="py-1.5 px-3 text-slate-600">{row.catatan || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excelAutoSort}
                  onChange={(e) => setExcelAutoSort(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                Langsung urutkan seluruh siswa di kelas sesuai abjad (A–Z)
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setExcelModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Tambahkan Siswa dari Excel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
