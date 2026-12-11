import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  BookOpenCheck,
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { ActionModalProvider } from './components/ActionModalProvider';
import { DashboardHome } from './components/DashboardHome';
import { LoginView } from './components/LoginView';
import { SchoolLogoBadge } from './components/SchoolLogoBadge';
import { AbsensiModule } from './components/modules/AbsensiModule';
import { GuruWaliModule } from './components/modules/GuruWaliModule';
import { InputDataKelas } from './components/modules/InputDataKelas';
import { PengaturanModule } from './components/modules/PengaturanModule';
import { PenilaianModule } from './components/modules/PenilaianModule';
import { WaliKelasModule } from './components/modules/WaliKelasModule';
import { auth } from './firebase/config';
import {
  ensureUserProfile,
  migrateLocalDatabaseIfEmpty,
  persistDatabaseChanges,
  subscribeUserDatabase,
} from './firebase/dbSync';
import { DigdayaDatabase, ModuleKey } from './types/digdaya';
import { createEmptyDatabase, loadDatabase } from './utils/storage';

const NAV_ITEMS: Array<{
  key: ModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { key: 'kelas', label: 'Input Data Kelas', icon: Users },
  { key: 'absensi', label: 'Absensi', icon: ClipboardCheck },
  { key: 'penilaian', label: 'Penilaian', icon: BookOpenCheck },
  { key: 'wali-kelas', label: 'Wali Kelas', icon: GraduationCap },
  { key: 'guru-wali', label: 'Guru Wali', icon: HeartHandshake },
  { key: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [db, setDb] = useState<DigdayaDatabase | null>(null);
  const [isLoadingCloud, setIsLoadingCloud] = useState(true);
  const [syncError, setSyncError] = useState<Error | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dbRef = useRef<DigdayaDatabase | null>(null);
  const hasSettingsDocRef = useRef(false);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const migrationAttemptedUidRef = useRef<string | null>(null);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        migrationAttemptedUidRef.current = null;
        hasSettingsDocRef.current = false;
        setIsLoadingCloud(true);
        loadDatabase()
          .then((localDb) => {
            setDb(localDb);
            setIsLoadingCloud(false);
          })
          .catch(() => {
            setDb(createEmptyDatabase());
            setIsLoadingCloud(false);
          });
      }
    });
    return unsubscribeAuth;
  }, []);

  // 2. Auth-gated Firestore real-time subscription
  const uid = firebaseUser?.uid || null;
  useEffect(() => {
    if (!authReady || !uid || !firebaseUser) return;

    let cancelled = false;
    let unsubscribeDb: (() => void) | null = null;
    setIsLoadingCloud(true);

    ensureUserProfile(firebaseUser)
      .then(() => {
        if (cancelled) return;
        unsubscribeDb = subscribeUserDatabase(
          uid,
          (cloudDb, meta) => {
            if (cancelled) return;
            hasSettingsDocRef.current = meta.hasSettingsDoc;
            setDb(cloudDb);
            dbRef.current = cloudDb;
            setIsLoadingCloud(false);

            if (migrationAttemptedUidRef.current !== uid) {
              migrationAttemptedUidRef.current = uid;
              migrateLocalDatabaseIfEmpty(uid, cloudDb, meta.hasSettingsDoc)
                .then((migrated) => {
                  if (migrated && !cancelled) {
                    hasSettingsDocRef.current = true;
                  }
                })
                .catch((err) => {
                  if (!cancelled) {
                    setSyncError(err instanceof Error ? err : new Error(String(err)));
                  }
                });
            }
          },
          (err) => {
            if (!cancelled) {
              setSyncError(err);
              setIsLoadingCloud(false);
            }
          }
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err : new Error(String(err)));
          setIsLoadingCloud(false);
        }
      });

    return () => {
      cancelled = true;
      if (unsubscribeDb) {
        unsubscribeDb();
      }
    };
  }, [authReady, uid, firebaseUser]);

  // Propagate critical Firestore errors to FirebaseErrorBoundary
  if (syncError) {
    throw syncError;
  }

  // Serialized, atomic cloud write handler
  const handleUpdateDb = useCallback(
    async (updater: (prev: DigdayaDatabase) => DigdayaDatabase) => {
      if (!firebaseUser) {
        throw new Error('Sesi akun Google tidak aktif. Silakan masuk kembali.');
      }

      const runTask = writeQueueRef.current.then(async () => {
        const current = dbRef.current;
        if (!current) return;
        const nextState = updater(current);
        const persisted = await persistDatabaseChanges(
          firebaseUser.uid,
          current,
          nextState,
          hasSettingsDocRef.current
        );
        hasSettingsDocRef.current = true;
        dbRef.current = persisted;
        setDb(persisted);
      });

      writeQueueRef.current = runTask.catch(() => {});
      await runTask;
    },
    [firebaseUser]
  );

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    setActiveModule('dashboard');
    await signOut(auth);
  };

  if (!authReady || isLoadingCloud || !db) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
          <p className="mt-3 text-sm font-medium text-slate-700">
            Menghubungkan data DIGDAYA 1.0 dengan Firebase...
          </p>
        </div>
      </div>
    );
  }

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.key === activeModule)?.label || 'Beranda';

  return (
    <ActionModalProvider>
      {!firebaseUser ? (
        <LoginView settings={db.settings} />
      ) : (
        <div className="min-h-screen relative flex">
          <div
            className="no-print fixed inset-0 z-0 app-bg-wallpaper pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="no-print fixed inset-0 z-0 bg-slate-50/75 pointer-events-none"
            aria-hidden="true"
          />
          {/* Mobile Overlay */}
          {mobileMenuOpen && (
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="no-print fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
            />
          )}

          {/* Sidebar */}
          <aside
            className={`no-print fixed inset-y-0 left-0 z-40 w-[264px] shrink-0 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
              mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {/* Brand + School Logo */}
            <div className="border-b border-slate-800 px-5 py-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <SchoolLogoBadge
                  logoDataUrl={db.settings.logoDataUrl}
                  schoolName={db.settings.namaSekolah}
                  sizeClass="h-10 w-10"
                  variant="dark"
                />
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-white truncate">
                    DIGDAYA 1.0
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {db.settings.namaSekolah || 'Data Guru Berdaya'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors text-left whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* User Footer & Logout */}
            <div className="border-t border-slate-800 p-4 space-y-3">
              <div className="px-1">
                <p className="text-xs font-medium text-white truncate">
                  {db.settings.namaGuru || firebaseUser.displayName || firebaseUser.email}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {db.settings.mataPelajaran || firebaseUser.email || 'Guru Mata Pelajaran'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar Aplikasi
              </button>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="relative z-10 flex-1 min-w-0 flex flex-col">
            {/* Top Header */}
            <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 lg:hidden"
                  aria-label="Buka menu navigasi"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="flex items-center gap-2 text-sm min-w-0">
                  <span className="font-medium text-slate-500 whitespace-nowrap hidden sm:inline">
                    DIGDAYA 1.0
                  </span>
                  <span className="text-slate-400 hidden sm:inline">/</span>
                  <span className="font-display font-semibold text-slate-900 truncate">
                    {currentNavLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
                  {db.settings.namaSekolah || 'Sekolah belum diatur'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModule('pengaturan')}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Pengaturan
                </button>
              </div>
            </header>

            {/* Module Viewport */}
            <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
              {activeModule === 'dashboard' && (
                <DashboardHome db={db} onNavigate={setActiveModule} />
              )}
              {activeModule === 'kelas' && (
                <InputDataKelas db={db} onUpdateDb={handleUpdateDb} />
              )}
              {activeModule === 'absensi' && (
                <AbsensiModule db={db} onUpdateDb={handleUpdateDb} />
              )}
              {activeModule === 'penilaian' && (
                <PenilaianModule db={db} onUpdateDb={handleUpdateDb} />
              )}
              {activeModule === 'wali-kelas' && (
                <WaliKelasModule db={db} onUpdateDb={handleUpdateDb} />
              )}
              {activeModule === 'guru-wali' && (
                <GuruWaliModule db={db} onUpdateDb={handleUpdateDb} />
              )}
              {activeModule === 'pengaturan' && (
                <PengaturanModule
                  db={db}
                  firebaseUser={firebaseUser}
                  onUpdateDb={handleUpdateDb}
                  onForceLogout={handleLogout}
                />
              )}
            </main>
          </div>
        </div>
      )}
    </ActionModalProvider>
  );
}
