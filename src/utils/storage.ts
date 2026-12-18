import { DigdayaDatabase } from '../types/digdaya';

const DB_NAME = 'digdaya_app_storage_v1';
const STORE_NAME = 'state';
const RECORD_KEY = 'primary_database';
const MIRROR_KEY = 'digdaya_mirror_backup_v1';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyDatabase(): DigdayaDatabase {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    initializedAt: now,
    lastSavedAt: now,
    settings: {
      instansi: '',
      namaSekolah: '',
      npsn: '',
      alamatSekolah: '',
      teleponSekolah: '',
      emailSekolah: '',
      kotaCetak: '',
      logoDataUrl: '',
      namaGuru: '',
      nipGuru: '',
      mataPelajaran: '',
      tahunAjaranAktif: '',
      namaKepalaSekolah: '',
      nipKepalaSekolah: '',
    },
    auth: {
      username: 'guru',
      password: '123456',
      isDefault: true,
      updatedAt: now,
    },
    classes: [],
    students: [],
    attendanceSessions: [],
    assessments: [],
    waliKelasLogs: [],
    waliKelasAttendanceSessions: [],
    mentees: [],
    guruWaliLogs: [],
  };
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB'));
  });
}

async function readFromIDB(): Promise<DigdayaDatabase | null> {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(RECORD_KEY);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as DigdayaDatabase | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Gagal membaca IndexedDB'));
    };
  });
}

async function writeToIDB(data: DigdayaDatabase): Promise<void> {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(data, RECORD_KEY);
    req.onsuccess = () => {
      db.close();
      resolve();
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Gagal menyimpan ke IndexedDB'));
    };
  });
}

function normalizeDatabase(raw: Partial<DigdayaDatabase>): DigdayaDatabase {
  const base = createEmptyDatabase();
  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    initializedAt: raw.initializedAt || base.initializedAt,
    lastSavedAt: raw.lastSavedAt || base.lastSavedAt,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
    },
    auth: {
      ...base.auth,
      ...(raw.auth || {}),
    },
    classes: Array.isArray(raw.classes) ? raw.classes : [],
    students: Array.isArray(raw.students) ? raw.students : [],
    attendanceSessions: Array.isArray(raw.attendanceSessions) ? raw.attendanceSessions : [],
    assessments: Array.isArray(raw.assessments) ? raw.assessments : [],
    waliKelasLogs: Array.isArray(raw.waliKelasLogs) ? raw.waliKelasLogs : [],
    waliKelasAttendanceSessions: Array.isArray(raw.waliKelasAttendanceSessions)
      ? raw.waliKelasAttendanceSessions
      : [],
    mentees: Array.isArray(raw.mentees) ? raw.mentees : [],
    guruWaliLogs: Array.isArray(raw.guruWaliLogs) ? raw.guruWaliLogs : [],
  };
}

function writeMirror(data: DigdayaDatabase): void {
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify(data));
  } catch {
    // Jika ukuran logo terlalu besar untuk localStorage, simpan versi tanpa logo ke mirror
    try {
      const compact: DigdayaDatabase = {
        ...data,
        settings: { ...data.settings, logoDataUrl: '' },
      };
      localStorage.setItem(MIRROR_KEY, JSON.stringify(compact));
    } catch {
      // Abaikan jika localStorage penuh
    }
  }
}

export async function loadDatabase(): Promise<DigdayaDatabase> {
  try {
    const idbData = await readFromIDB();
    if (idbData) {
      return normalizeDatabase(idbData);
    }
  } catch {
    // Lanjut cek localStorage mirror jika IndexedDB gagal
  }

  try {
    const mirrorRaw = localStorage.getItem(MIRROR_KEY);
    if (mirrorRaw) {
      const parsed = normalizeDatabase(JSON.parse(mirrorRaw) as Partial<DigdayaDatabase>);
      // Sinkronkan kembali ke IndexedDB
      try {
        await writeToIDB(parsed);
      } catch {
        // Abaikan jika gagal
      }
      return parsed;
    }
  } catch {
    // Abaikan jika JSON rusak
  }

  // Pertama kali dijalankan: inisialisasi database KOSONG tanpa data sampel
  const freshEmpty = createEmptyDatabase();
  await saveDatabase(freshEmpty);
  return freshEmpty;
}

export async function saveDatabase(data: DigdayaDatabase): Promise<DigdayaDatabase> {
  const updated: DigdayaDatabase = {
    ...data,
    lastSavedAt: new Date().toISOString(),
  };

  try {
    await writeToIDB(updated);
  } catch {
    // Fallback ke localStorage
  }

  writeMirror(updated);
  return updated;
}

export function validateBackupPayload(jsonText: string): DigdayaDatabase {
  const parsed = JSON.parse(jsonText) as Partial<DigdayaDatabase>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file cadangan tidak valid.');
  }
  const hasCoreKeys =
    'settings' in parsed &&
    'classes' in parsed &&
    'students' in parsed &&
    'attendanceSessions' in parsed &&
    'assessments' in parsed;

  if (!hasCoreKeys) {
    throw new Error('Struktur file cadangan tidak sesuai dengan format DIGDAYA 1.0.');
  }

  return normalizeDatabase(parsed);
}

export function exportDatabaseToFile(db: DigdayaDatabase): void {
  const payload = JSON.stringify(db, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const datePart = new Date().toISOString().slice(0, 10);
  const schoolSlug = (db.settings.namaSekolah || 'digdaya')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const link = document.createElement('a');
  link.href = url;
  link.download = `cadangan-${schoolSlug || 'digdaya'}-${datePart}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
