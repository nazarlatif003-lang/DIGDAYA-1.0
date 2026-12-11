import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Info, Lock, LogIn, User } from 'lucide-react';
import { AuthConfig, SchoolSettings } from '../types/digdaya';
import { SchoolLogoBadge } from './SchoolLogoBadge';

interface LoginViewProps {
  settings: SchoolSettings;
  auth: AuthConfig;
  onLoginSuccess: (rememberDevice: boolean) => void;
}

export function LoginView({ settings, auth, onLoginSuccess }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const inputUser = username.trim();
    if (!inputUser || !password) {
      setErrorMsg('Username dan password wajib diisi.');
      return;
    }

    if (inputUser !== auth.username || password !== auth.password) {
      setErrorMsg('Username atau password tidak sesuai. Silakan periksa kembali.');
      return;
    }

    onLoginSuccess(rememberDevice);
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
                Tersinkronisasi otomatis ke Firebase Cloud · Tanpa login akun Google · Mendukung cetak kop sekolah resmi
              </p>
            </div>
          </div>
        </div>

        {/* Right Login Form Panel */}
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
                Masuk ke Aplikasi
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Masukkan username dan password Anda untuk mengakses seluruh modul administrasi guru yang tersinkronisasi ke Firebase tanpa perlu menautkan email.
              </p>
            </div>

            {auth.isDefault && (
              <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
                <div className="flex items-start gap-2.5">
                  <Info className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-blue-950">
                      Akses Masuk Default Awal:
                    </p>
                    <p className="mt-1 font-mono text-blue-900">
                      Username: <span className="font-semibold">guru</span> &nbsp;|&nbsp; Password:{' '}
                      <span className="font-semibold">123456</span>
                    </p>
                    <p className="mt-1 text-blue-800">
                      Anda dapat mengubah username dan password kapan saja melalui menu Pengaturan.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberDevice}
                    onChange={(e) => setRememberDevice(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  Tetap masuk di perangkat ini
                </label>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
              >
                <LogIn className="h-4 w-4" />
                Masuk ke Aplikasi
              </button>
            </form>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
