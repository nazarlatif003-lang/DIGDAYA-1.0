import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  ImagePlus,
  KeyRound,
  RotateCcw,
  Save,
  School,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../../firebase/config';
import { compressLogoDataUrl } from '../../firebase/dbSync';
import { DigdayaDatabase, SchoolSettings } from '../../types/digdaya';
import {
  createEmptyDatabase,
  exportDatabaseToFile,
  validateBackupPayload,
} from '../../utils/storage';
import { useActionModal } from '../ActionModalProvider';
import { SchoolLogoBadge } from '../SchoolLogoBadge';

interface PengaturanModuleProps {
  db: DigdayaDatabase;
  onUpdateDb: (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => Promise<void>;
  onForceLogout: () => void;
}

export function PengaturanModule({
  db,
  onUpdateDb,
  onForceLogout,
}: PengaturanModuleProps) {
  const { confirmAndExecute, showValidationAlert } = useActionModal();
  const [formSettings, setFormSettings] = useState<SchoolSettings>({ ...db.settings });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(db.auth.username);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFormSettings({ ...db.settings });
  }, [db.settings]);

  useEffect(() => {
    setNewUsername(db.auth.username);
  }, [db.auth.username]);

  const handleSettingChange = (field: keyof SchoolSettings, value: string) => {
    setFormSettings((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveIdentityAndSchool = (e: React.FormEvent) => {
    e.preventDefault();
    confirmAndExecute({
      actionType: 'edit',
      title: 'Konfirmasi Penyimpanan Identitas & Kop Laporan',
      description:
        'Apakah Anda yakin ingin menyimpan perubahan identitas guru mapel, kepala sekolah, dan profil sekolah?',
      detailText: `${formSettings.namaSekolah || 'Sekolah belum diisi'} · Guru: ${
        formSettings.namaGuru || 'Belum diisi'
      }`,
      successMessage:
        'Identitas guru mapel, kepala sekolah, dan profil kop sekolah berhasil diperbarui dan disinkronkan ke Firebase.',
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          settings: { ...formSettings },
        }));
      },
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showValidationAlert('Format File Tidak Didukung', 'Pilih file gambar (PNG, JPG, atau SVG).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showValidationAlert('Ukuran Logo Terlalu Besar', 'Maksimal ukuran file logo adalah 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;
      const dataUrl = await compressLogoDataUrl(rawDataUrl);
      if (!dataUrl) {
        showValidationAlert(
          'Logo Gagal Diproses',
          'File gambar tidak dapat dioptimalkan untuk penyimpanan cloud. Gunakan file PNG atau JPG lain.'
        );
        return;
      }
      confirmAndExecute({
        actionType: db.settings.logoDataUrl ? 'edit' : 'add',
        title: 'Konfirmasi Pemasangan Logo Sekolah',
        description:
          'Logo sekolah ini akan ditampilkan pada halaman Login, Dashboard, dan Kop Laporan saat dicetak.',
        detailText: `File: ${file.name}`,
        successMessage:
          'Logo sekolah berhasil disimpan dan diterapkan pada Login, Dashboard, serta Kop Laporan.',
        onConfirm: async () => {
          setFormSettings((prev) => ({ ...prev, logoDataUrl: dataUrl }));
          await onUpdateDb((prev) => ({
            ...prev,
            settings: { ...prev.settings, logoDataUrl: dataUrl },
          }));
        },
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveLogo = () => {
    if (!formSettings.logoDataUrl && !db.settings.logoDataUrl) return;
    confirmAndExecute({
      actionType: 'delete',
      title: 'Konfirmasi Penghapusan Logo Sekolah',
      description: 'Hapus logo sekolah yang saat ini terpasang?',
      successMessage: 'Logo sekolah berhasil dihapus.',
      onConfirm: async () => {
        setFormSettings((prev) => ({ ...prev, logoDataUrl: '' }));
        await onUpdateDb((prev) => ({
          ...prev,
          settings: { ...prev.settings, logoDataUrl: '' },
        }));
      },
    });
  };

  const handleSaveCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUsername = newUsername.trim();
    if (currentPassword !== db.auth.password) {
      showValidationAlert('Password Lama Salah', 'Password lama yang Anda masukkan tidak sesuai.');
      return;
    }
    if (cleanedUsername.length < 3 || cleanedUsername.length > 64) {
      showValidationAlert('Username Tidak Valid', 'Username harus antara 3 hingga 64 karakter.');
      return;
    }
    if (newPassword && (newPassword.length < 4 || newPassword.length > 128)) {
      showValidationAlert('Password Baru Terlalu Pendek', 'Password baru minimal 4 karakter dan maksimal 128 karakter.');
      return;
    }
    if (newPassword && newPassword !== confirmNewPassword) {
      showValidationAlert('Konfirmasi Tidak Cocok', 'Password baru dan konfirmasi password tidak sama.');
      return;
    }

    const finalPassword = newPassword ? newPassword : db.auth.password;
    confirmAndExecute({
      actionType: 'edit',
      title: 'Konfirmasi Perubahan Akses Login',
      description:
        'Apakah Anda yakin ingin memperbarui username atau password masuk aplikasi?',
      detailText: `Username baru: ${cleanedUsername}${newPassword ? ' · Password ikut diperbarui' : ''}`,
      successMessage:
        'Username dan password masuk berhasil diperbarui dan disinkronkan ke Firebase.',
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          auth: {
            username: cleanedUsername,
            password: finalPassword,
            isDefault: cleanedUsername === 'guru' && finalPassword === '123456',
            updatedAt: new Date().toISOString(),
          },
        }));
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      },
    });
  };

  const handleBackupDownload = () => {
    exportDatabaseToFile(db);
  };

  const handleRestoreFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const restored = validateBackupPayload(text);
        confirmAndExecute({
          actionType: 'restore',
          title: 'Konfirmasi Pemulihan Data Cadangan',
          description:
            'Seluruh data aplikasi saat ini akan digantikan oleh data dari file cadangan yang Anda pilih.',
          detailText: `Isi cadangan: ${restored.classes.length} kelas · ${restored.students.length} siswa · ${restored.attendanceSessions.length} sesi absensi · ${restored.assessments.length} daftar nilai`,
          successMessage:
            'Seluruh data aplikasi berhasil dipulihkan dari file cadangan.',
          onConfirm: async () => {
            await onUpdateDb(() => restored);
            setFormSettings({ ...restored.settings });
            setNewUsername(restored.auth.username);
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'File cadangan tidak dapat dibaca.';
        showValidationAlert('Gagal Memeriksa Cadangan', msg);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetOperational = () => {
    confirmAndExecute({
      actionType: 'reset',
      title: 'Konfirmasi Reset Data Operasional',
      description:
        'Tindakan ini akan mengosongkan seluruh data kelas, siswa, absensi, nilai, wali kelas, dan guru wali. Identitas sekolah, logo, dan akun login tetap dipertahankan.',
      detailText: 'Data akan dikosongkan permanen (tidak ada data sampel yang ditambahkan).',
      successMessage:
        'Data operasional berhasil direset ke kondisi kosong.',
      onConfirm: async () => {
        await onUpdateDb((prev) => ({
          ...prev,
          classes: [],
          students: [],
          attendanceSessions: [],
          assessments: [],
          waliKelasLogs: [],
          mentees: [],
          guruWaliLogs: [],
        }));
      },
    });
  };

  const handleResetFullFactory = () => {
    confirmAndExecute({
      actionType: 'reset',
      title: 'Konfirmasi Reset Total Aplikasi',
      description:
        'Tindakan ini akan menghapus seluruh data operasional, identitas sekolah, logo, serta mengembalikan akun login ke default (guru / 123456).',
      detailText: 'Pastikan Anda sudah mengunduh cadangan data sebelum melakukan reset total.',
      successMessage:
        'Seluruh data aplikasi berhasil direset total ke kondisi awal kosong.',
      onConfirm: async () => {
        const empty = createEmptyDatabase();
        await onUpdateDb(() => empty);
        setFormSettings({ ...empty.settings });
        setNewUsername(empty.auth.username);
        onForceLogout();
      },
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Pengaturan Aplikasi & Cadangan Data
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola identitas guru mapel, kepala sekolah, kop laporan & logo sekolah, akun login, serta pencadangan data.
        </p>
      </div>

      {/* Section 1: Logo Sekolah & Preview Kop Laporan */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <SchoolLogoBadge
              logoDataUrl={formSettings.logoDataUrl}
              schoolName={formSettings.namaSekolah}
              sizeClass="h-14 w-14"
            />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Logo Sekolah
              </h2>
              <p className="text-xs text-slate-600">
                Tampil otomatis di halaman Login, Dashboard, dan Kop Laporan cetak.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {formSettings.logoDataUrl ? 'Ganti Logo Sekolah' : 'Unggah Logo Sekolah'}
            </button>
            {formSettings.logoDataUrl && (
              <button
                type="button"
                onClick={handleRemoveLogo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {/* Mini Preview Kop Laporan */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-[11px] font-medium text-slate-500 mb-3">
            Pratinjau Kop Laporan Resmi (Saat Dicetak):
          </p>
          <div className="rounded border border-slate-300 bg-white p-4 flex items-center gap-4 border-b-[3px] border-b-slate-900">
            <SchoolLogoBadge
              logoDataUrl={formSettings.logoDataUrl}
              schoolName={formSettings.namaSekolah}
              sizeClass="h-14 w-14"
            />
            <div className="flex-1 text-center">
              <p className="text-[11px] font-semibold uppercase text-slate-700">
                {formSettings.instansi || 'DINAS PENDIDIKAN / KEMENTERIAN AGAMA'}
              </p>
              <p className="font-display text-sm font-bold uppercase text-slate-950">
                {formSettings.namaSekolah || 'NAMA SEKOLAH ANDA'}
              </p>
              <p className="text-[11px] text-slate-600">
                {[
                  formSettings.npsn ? `NPSN: ${formSettings.npsn}` : '',
                  formSettings.alamatSekolah || 'Alamat lengkap sekolah',
                  formSettings.teleponSekolah ? `Telp. ${formSettings.teleponSekolah}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="w-14 shrink-0" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Section 2: Identitas Guru, Kepala Sekolah & Sekolah */}
      <form
        onSubmit={handleSaveIdentityAndSchool}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
      >
        <div>
          <div className="flex items-center gap-2">
            <School className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Identitas Sekolah & Kop Laporan
            </h2>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Instansi / Dinas (Baris Atas Kop)
              </label>
              <input
                type="text"
                value={formSettings.instansi}
                onChange={(e) => handleSettingChange('instansi', e.target.value)}
                placeholder="Contoh: PEMERINTAH PROVINSI JAWA BARAT · DINAS PENDIDIKAN"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Sekolah
              </label>
              <input
                type="text"
                value={formSettings.namaSekolah}
                onChange={(e) => handleSettingChange('namaSekolah', e.target.value)}
                placeholder="Contoh: SMA Negeri 1 Nusantara"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">NPSN</label>
              <input
                type="text"
                value={formSettings.npsn}
                onChange={(e) => handleSettingChange('npsn', e.target.value)}
                placeholder="Nomor Pokok Sekolah Nasional"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kota / Kabupaten (Untuk Tanggal Tanda Tangan)
              </label>
              <input
                type="text"
                value={formSettings.kotaCetak}
                onChange={(e) => handleSettingChange('kotaCetak', e.target.value)}
                placeholder="Contoh: Bandung"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Alamat Lengkap Sekolah
              </label>
              <input
                type="text"
                value={formSettings.alamatSekolah}
                onChange={(e) => handleSettingChange('alamatSekolah', e.target.value)}
                placeholder="Jalan, Kecamatan, Kabupaten/Kota, Kode Pos"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Telepon Sekolah
              </label>
              <input
                type="text"
                value={formSettings.teleponSekolah}
                onChange={(e) => handleSettingChange('teleponSekolah', e.target.value)}
                placeholder="Contoh: (022) 1234567"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Email / Website Sekolah
              </label>
              <input
                type="text"
                value={formSettings.emailSekolah}
                onChange={(e) => handleSettingChange('emailSekolah', e.target.value)}
                placeholder="Contoh: info@sekolah.sch.id"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Identitas Guru Mapel & Kepala Sekolah
            </h2>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Guru Mata Pelajaran
              </label>
              <input
                type="text"
                value={formSettings.namaGuru}
                onChange={(e) => handleSettingChange('namaGuru', e.target.value)}
                placeholder="Nama lengkap beserta gelar"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                NIP / NUPTK Guru
              </label>
              <input
                type="text"
                value={formSettings.nipGuru}
                onChange={(e) => handleSettingChange('nipGuru', e.target.value)}
                placeholder="Nomor induk pegawai"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Mata Pelajaran Utama
              </label>
              <input
                type="text"
                value={formSettings.mataPelajaran}
                onChange={(e) => handleSettingChange('mataPelajaran', e.target.value)}
                placeholder="Contoh: Bahasa Indonesia / Matematika"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tahun Ajaran Aktif
              </label>
              <input
                type="text"
                value={formSettings.tahunAjaranAktif}
                onChange={(e) => handleSettingChange('tahunAjaranAktif', e.target.value)}
                placeholder="Contoh: 2026/2027"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                value={formSettings.namaKepalaSekolah}
                onChange={(e) => handleSettingChange('namaKepalaSekolah', e.target.value)}
                placeholder="Nama lengkap beserta gelar"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                NIP Kepala Sekolah
              </label>
              <input
                type="text"
                value={formSettings.nipKepalaSekolah}
                onChange={(e) => handleSettingChange('nipKepalaSekolah', e.target.value)}
                placeholder="NIP Kepala Sekolah"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
          >
            <Save className="h-4 w-4" />
            Simpan Identitas & Kop Laporan
          </button>
        </div>
      </form>

      {/* Section 3: Pengaturan Akun Login & Sinkronisasi Firebase */}
      <form
        onSubmit={handleSaveCredentials}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Username &amp; Password Login
              </h2>
              <p className="text-xs text-slate-600">
                Ubah username dan password masuk tanpa perlu menautkan akun Google. Tersinkronisasi otomatis ke Firebase ({FIREBASE_PROJECT_ID}).
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 whitespace-nowrap self-start sm:self-auto">
            <Cloud className="h-3.5 w-3.5" />
            <ShieldCheck className="h-3.5 w-3.5" />
            Sinkronisasi Firebase Aktif
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Username Baru *
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={64}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Password Lama (Untuk Konfirmasi) *
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Masukkan password saat ini"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Password Baru (Opsional, kosongkan jika tidak diubah)
            </label>
            <input
              type="password"
              minLength={4}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 4 karakter"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Ulangi Password Baru
            </label>
            <input
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Ketik ulang password baru"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Perbarui Username &amp; Password
          </button>
        </div>
      </form>

      {/* Section 4: Pencadangan, Pemulihan & Reset Data */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Pencadangan, Pemulihan & Reset Data
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Aplikasi bersifat stabil dan tidak akan mereset data secara otomatis. Lakukan pencadangan berkala untuk keamanan arsip.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Pencadangan Data (Backup)
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Unduh seluruh data kelas, siswa, absensi, nilai, wali kelas, guru wali, serta pengaturan ke dalam satu file JSON.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={handleBackupDownload}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-blue-700" />
                Unduh File Cadangan (.json)
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Pemulihan Data (Restore)
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Pulihkan seluruh data dari file cadangan (.json) yang pernah Anda unduh sebelumnya.
              </p>
            </div>
            <div>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4 text-blue-700" />
                Pilih File Cadangan untuk Dipulihkan
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-red-200 bg-red-50/50 p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-red-900">
              Reset Data Aplikasi (Hanya Atas Permintaan Admin)
            </h3>
            <p className="mt-1 text-xs text-red-800">
              Data akan dikosongkan ke kondisi nol tanpa data sampel. Pastikan Anda telah mencadangkan data terlebih dahulu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetOperational}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Data Kelas & Nilai
            </button>
            <button
              type="button"
              onClick={handleResetFullFactory}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Total Aplikasi
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
