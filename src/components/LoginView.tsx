import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { motion } from 'motion/react';
import { Cloud, LogIn, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase/config';
import { SchoolSettings } from '../types/digdaya';
import { SchoolLogoBadge } from './SchoolLogoBadge';

interface LoginViewProps {
  settings: SchoolSettings;
}

function getFriendlyAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : '';

  if (code === 'auth/popup-closed-by-user') {
    return 'Jendela login Google ditutup sebelum proses masuk selesai. Silakan coba lagi.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir oleh browser Anda. Izinkan popup untuk situs ini lalu coba kembali.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Permintaan login sebelumnya dibatalkan. Silakan klik tombol Masuk dengan Google kembali.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda lalu coba lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain aplikasi belum terdaftar di Firebase Authorized Domains.';
  }
  return msg || 'Gagal masuk dengan akun Google. Silakan coba kembali.';
}

export function LoginView({ settings }: LoginViewProps) {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setErrorMsg('');
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err));
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen app-bg-wallpaper relative flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="absolute inset-0 bg-slate-950/25 pointer-events-none" aria-hidden="true" />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm grid grid-cols-1 lg:grid-cols-12 items-stretch"
      >
        {/* Left Visual Panel */}
        <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between bg-slate-900 text-white overflow-hidden">
          {!imageFailed ? (
            <img
              src="/src/assets/images/login_academic_desk_1796107846361.jpg"
              alt="Meja kerja administrasi guru di perpustakaan sekolah"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/55 to-slate-950/45" />

          <div className="relative z-10 p-8">
            <p className="text-xs font-medium tracking-wider uppercase text-blue-300">
              Platform Administrasi Guru Mapel
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold leading-snug text-white text-balance">
              DIGDAYA 1.0
            </h2>
            <p className="mt-1 text-sm text-slate-200">
              Digitalisasi Data Guru Berdaya
            </p>
          </div>

          <div className="relative z-10 p-8 space-y-3">
            <div className="border-t border-white/20 pt-4">
              <p className="text-sm leading-relaxed text-slate-100">
                Terintegrasi untuk pengelolaan data kelas, absensi harian, penilaian dan revisi nilai, pendampingan wali kelas, hingga pembinaan guru wali.
              </p>
              <p className="mt-3 text-xs text-slate-300">
                Tersinkronisasi aman ke Firebase Cloud · Akses lintas perangkat · Mendukung cetak kop sekolah resmi
              </p>
            </div>
          </div>
        </div>

        {/* Right Login Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto">
            <div className="flex items-center gap-4">
              <SchoolLogoBadge
                logoDataUrl={settings.logoDataUrl}
                schoolName={settings.namaSekolah}
                sizeClass="h-14 w-14"
              />
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-slate-900 truncate">
                  DIGDAYA 1.0
                </h1>
                <p className="text-sm text-slate-600 truncate">
                  {settings.namaSekolah || 'Digitalisasi Data Guru Berdaya'}
                </p>
                {settings.namaGuru && (
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {settings.namaGuru}
                    {settings.mataPelajaran ? ` · ${settings.mataPelajaran}` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-8 border-t border-slate-200 pt-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Masuk ke Ruang Kerja Guru
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Masuk menggunakan akun Google Anda untuk menyinkronkan data kelas, absensi, nilai, wali kelas, dan guru wali ke Firebase Cloud Firestore secara aman.
              </p>
            </div>

            <div className="mt-6 space-y-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-3">
                <Cloud className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Sinkronisasi Cloud Firebase:</span>{' '}
                  Data tersimpan otomatis per akun Google dan dapat dibuka dari perangkat mana saja.
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-3">
                <ShieldCheck className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Perlindungan Data Pribadi:</span>{' '}
                  Hanya akun Google Anda yang memiliki izin membaca dan mengelola seluruh arsip kelas Anda.
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {errorMsg}
              </div>
            )}

            <div className="mt-6">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="w-full inline-flex items-center justify-center gap-3 rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-60"
              >
                {isSigningIn ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Menghubungkan ke Akun Google...
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    Masuk dengan Akun Google
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
