import React from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  Settings,
  Users,
} from 'lucide-react';
import { DigdayaDatabase, ModuleKey } from '../types/digdaya';
import { SchoolLogoBadge } from './SchoolLogoBadge';

interface DashboardHomeProps {
  db: DigdayaDatabase;
  onNavigate: (module: ModuleKey) => void;
}

export function DashboardHome({ db, onNavigate }: DashboardHomeProps) {
  const { settings, classes, students, attendanceSessions, assessments, waliKelasLogs, mentees, guruWaliLogs } =
    db;

  const activeWaliCases = waliKelasLogs.filter((l) => l.status === 'Proses').length;
  const activeGuruWaliCases = guruWaliLogs.filter((l) => l.status === 'Pantau').length;

  const isSchoolProfileMissing = !settings.namaSekolah || !settings.namaGuru;
  const isDataEmpty = classes.length === 0 && students.length === 0;

  const metrics = [
    {
      label: 'Total Kelas',
      value: classes.length,
      sub: 'Tersinkronisasi ke seluruh modul',
      target: 'kelas' as ModuleKey,
    },
    {
      label: 'Total Siswa',
      value: students.length,
      sub: 'Terdaftar pada daftar kelas',
      target: 'kelas' as ModuleKey,
    },
    {
      label: 'Sesi Absensi',
      value: attendanceSessions.length,
      sub: 'Rekaman pertemuan tersimpan',
      target: 'absensi' as ModuleKey,
    },
    {
      label: 'Daftar Penilaian',
      value: assessments.length,
      sub: 'Komponen nilai per kelas',
      target: 'penilaian' as ModuleKey,
    },
    {
      label: 'Wali Kelas Aktif',
      value: activeWaliCases,
      sub: `Dari total ${waliKelasLogs.length} catatan pembinaan`,
      target: 'wali-kelas' as ModuleKey,
    },
    {
      label: 'Siswa Binaan Guru Wali',
      value: mentees.length,
      sub: `${activeGuruWaliCases} dalam pemantauan`,
      target: 'guru-wali' as ModuleKey,
    },
  ];

  const shortcuts: Array<{
    key: ModuleKey;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'kelas',
      title: '1. Input Data Kelas',
      description:
        'Buat kelas baru, tambahkan daftar siswa, dan urutkan nama sesuai abjad secara otomatis.',
      icon: Users,
    },
    {
      key: 'absensi',
      title: '2. Absensi Siswa',
      description:
        'Catat kehadiran harian (Hadir, Sakit, Ijin, Dispen, Alpa) serta cetak rekap per kelas.',
      icon: ClipboardCheck,
    },
    {
      key: 'penilaian',
      title: '3. Penilaian',
      description:
        'Kelola daftar nilai per kelas, cari dan revisi nilai dengan cepat, serta pantau ketuntasan.',
      icon: BookOpenCheck,
    },
    {
      key: 'wali-kelas',
      title: '4. Wali Kelas',
      description:
        'Kontrol kondisi siswa, lakukan pembinaan, pembimbingan, dan dokumentasi problem solving.',
      icon: GraduationCap,
    },
    {
      key: 'guru-wali',
      title: '5. Guru Wali',
      description:
        'Kelola siswa binaan lintas kelas untuk pembinaan karakter, akademik, dan solusi masalah.',
      icon: HeartHandshake,
    },
    {
      key: 'pengaturan',
      title: '6. Pengaturan & Cadangan',
      description:
        'Atur identitas guru, kepala sekolah, kop laporan, logo sekolah, akun login, serta backup/restore.',
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Identity Header Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <SchoolLogoBadge
              logoDataUrl={settings.logoDataUrl}
              schoolName={settings.namaSekolah}
              sizeClass="h-16 w-16"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {settings.instansi || 'Identitas Instansi Belum Diatur'}
              </p>
              <h1 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
                {settings.namaSekolah || 'DIGDAYA 1.0 – Digitalisasi Data Guru Berdaya'}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                <span>Guru: {settings.namaGuru || 'Belum diisi'}</span>
                <span aria-hidden="true">·</span>
                <span>Mapel: {settings.mataPelajaran || 'Belum diisi'}</span>
                {settings.tahunAjaranAktif && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Tahun Ajaran {settings.tahunAjaranAktif}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('pengaturan')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Settings className="h-4 w-4 text-slate-500" />
              Lengkapi Pengaturan
            </button>
          </div>
        </div>
      </section>

      {/* First-Time Empty Guidance (Never seeds sample data) */}
      {(isDataEmpty || isSchoolProfileMissing) && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Ruang Kerja Siap Digunakan (Data Awal Kosong)
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            Aplikasi ini sengaja dimulai tanpa data contoh agar data asli Anda selalu bersih dan stabil. Mulai dengan melengkapi identitas sekolah/guru atau langsung membuat kelas pertama Anda.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {isDataEmpty && (
              <button
                type="button"
                onClick={() => onNavigate('kelas')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                Buat Kelas Pertama
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            {isSchoolProfileMissing && (
              <button
                type="button"
                onClick={() => onNavigate('pengaturan')}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-800 transition-colors hover:bg-blue-50 whitespace-nowrap"
              >
                Isi Identitas Sekolah & Logo
              </button>
            )}
          </div>
        </section>
      )}

      {/* 6 Numeric Metrics */}
      <section>
        <h2 className="font-display text-sm font-semibold text-slate-700 mb-3">
          Ringkasan Data Tersimpan
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {metrics.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="text-left rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 hover:bg-slate-50/60"
            >
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{item.sub}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 6 Module Directory */}
      <section>
        <h2 className="font-display text-sm font-semibold text-slate-700 mb-3">
          Modul Administrasi Guru Mapel
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shortcuts.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.key}
                type="button"
                onClick={() => onNavigate(mod.key)}
                className="group text-left rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between transition-colors hover:border-blue-300 hover:bg-slate-50/50"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 group-hover:border-blue-200 group-hover:bg-blue-50 group-hover:text-blue-700 transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                    {mod.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {mod.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
