import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Assessment,
  AssessmentCategory,
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  AuthConfig,
  ClassRoom,
  CoachingLog,
  DigdayaDatabase,
  Gender,
  GradeItem,
  GuruWaliCategory,
  GuruWaliLog,
  MenteeStudent,
  SchoolSettings,
  Student,
  WaliKelasAttendanceSession,
  WaliKelasCategory,
} from '../types/digdaya';
import { createEmptyDatabase, generateId, loadDatabase, saveDatabase } from '../utils/storage';
import {
  DEFAULT_WORKSPACE_ID,
  firestore,
  handleFirestoreError,
  OperationType,
} from './config';

// ============================================================================
// Constants matching firebase-blueprint.json & firestore.rules verbatim
// ============================================================================
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALID_GENDERS: Gender[] = ['L', 'P'];
const VALID_ATTENDANCE_STATUSES: AttendanceStatus[] = ['H', 'S', 'I', 'D', 'A'];
const VALID_ASSESSMENT_CATEGORIES: AssessmentCategory[] = [
  'Tugas',
  'Ulangan Harian',
  'PTS',
  'PAS',
  'Praktik',
  'Proyek',
  'Lainnya',
];
const VALID_WALI_KELAS_CATEGORIES: WaliKelasCategory[] = [
  'Pembinaan',
  'Pembimbingan',
  'Problem Solving',
];
const VALID_GURU_WALI_CATEGORIES: GuruWaliCategory[] = [
  'Pembinaan Karakter',
  'Pembimbingan Akademik',
  'Problem Solving',
];

const MAX_LOGO_LENGTH = 250000;
const MAX_MAP_ENTRIES = 300;
const BATCH_CHUNK_SIZE = 400;

function clampString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function sanitizeId(value: unknown, fallbackPrefix = 'id'): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw.length >= 1 && raw.length <= 128 && ID_REGEX.test(raw)) {
    return raw;
  }
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1 && ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return generateId(fallbackPrefix);
}

function normalizeDateString(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (DATE_REGEX.test(raw)) return raw;
  return new Date().toISOString().slice(0, 10);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

export async function compressLogoDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl || dataUrl.length <= 180000 || !dataUrl.startsWith('data:image/')) {
    return clampString(dataUrl, MAX_LOGO_LENGTH);
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return clampString(dataUrl, MAX_LOGO_LENGTH);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      let width = img.naturalWidth || maxDim;
      let height = img.naturalHeight || maxDim;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= MAX_LOGO_LENGTH) {
        resolve(pngUrl);
        return;
      }
      const webpUrl = canvas.toDataURL('image/webp', 0.85);
      if (webpUrl.length <= MAX_LOGO_LENGTH) {
        resolve(webpUrl);
        return;
      }
      const jpgUrl = canvas.toDataURL('image/jpeg', 0.82);
      resolve(jpgUrl.length <= MAX_LOGO_LENGTH ? jpgUrl : '');
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

function sanitizeSettingsPayload(workspaceId: string, settings: SchoolSettings) {
  return {
    workspaceId,
    instansi: clampString(settings.instansi, 200),
    namaSekolah: clampString(settings.namaSekolah, 200),
    npsn: clampString(settings.npsn, 40),
    alamatSekolah: clampString(settings.alamatSekolah, 300),
    teleponSekolah: clampString(settings.teleponSekolah, 60),
    emailSekolah: clampString(settings.emailSekolah, 120),
    kotaCetak: clampString(settings.kotaCetak, 100),
    logoDataUrl: clampString(settings.logoDataUrl, MAX_LOGO_LENGTH),
    namaGuru: clampString(settings.namaGuru, 150),
    nipGuru: clampString(settings.nipGuru, 60),
    mataPelajaran: clampString(settings.mataPelajaran, 120),
    tahunAjaranAktif: clampString(settings.tahunAjaranAktif, 40),
    namaKepalaSekolah: clampString(settings.namaKepalaSekolah, 150),
    nipKepalaSekolah: clampString(settings.nipKepalaSekolah, 60),
  };
}

function sanitizeAuthPayload(workspaceId: string, authConfig: AuthConfig) {
  const uname = clampString((authConfig.username || 'guru').trim(), 64);
  const pwd = clampString(authConfig.password || '123456', 128);
  return {
    workspaceId,
    username: uname.length >= 3 ? uname : 'guru',
    password: pwd.length >= 4 ? pwd : '123456',
    isDefault: Boolean(authConfig.isDefault),
  };
}

function sanitizeClassPayload(workspaceId: string, cls: ClassRoom) {
  return {
    workspaceId,
    nama: clampString(cls.nama.trim(), 100) || 'Kelas',
    tingkat: clampString(cls.tingkat, 60),
    mataPelajaran: clampString(cls.mataPelajaran, 120),
    tahunAjaran: clampString(cls.tahunAjaran, 40),
    keterangan: clampString(cls.keterangan, 300),
    isWaliKelas: Boolean(cls.isWaliKelas),
  };
}

function sanitizeStudentPayload(workspaceId: string, student: Student, classId: string) {
  const gender: Gender = VALID_GENDERS.includes(student.jenisKelamin)
    ? student.jenisKelamin
    : 'L';
  const orderIdx = Number.isFinite(student.orderIndex)
    ? Math.max(0, Math.min(10000, Math.trunc(student.orderIndex)))
    : 0;
  return {
    workspaceId,
    classId,
    nis: clampString(student.nis, 50),
    nama: clampString(student.nama.trim(), 150) || 'Siswa',
    jenisKelamin: gender,
    kontak: clampString(student.kontak, 100),
    catatan: clampString(student.catatan, 300),
    orderIndex: orderIdx,
  };
}

function sanitizeAttendanceRecords(
  raw: Record<string, AttendanceRecord> | undefined
): Record<string, AttendanceRecord> {
  const out: Record<string, AttendanceRecord> = {};
  if (!raw || typeof raw !== 'object') return out;
  const entries = Object.entries(raw).slice(0, MAX_MAP_ENTRIES);
  for (const [k, v] of entries) {
    if (!k || !v || typeof v !== 'object') continue;
    const status: AttendanceStatus = VALID_ATTENDANCE_STATUSES.includes(v.status)
      ? v.status
      : 'H';
    out[clampString(k, 128)] = {
      status,
      note: clampString(v.note, 200),
    };
  }
  return out;
}

function sanitizeAttendancePayload(
  workspaceId: string,
  session: AttendanceSession,
  classId: string
) {
  return {
    workspaceId,
    classId,
    date: normalizeDateString(session.date),
    pertemuanKe: clampString(session.pertemuanKe, 40),
    materi: clampString(session.materi, 500),
    records: sanitizeAttendanceRecords(session.records),
  };
}

function sanitizeGradeScores(
  raw: Record<string, GradeItem> | undefined
): Record<string, GradeItem> {
  const out: Record<string, GradeItem> = {};
  if (!raw || typeof raw !== 'object') return out;
  const entries = Object.entries(raw).slice(0, MAX_MAP_ENTRIES);
  for (const [k, v] of entries) {
    if (!k || !v || typeof v !== 'object') continue;
    let score: number | null = null;
    if (typeof v.score === 'number' && Number.isFinite(v.score)) {
      score = Math.max(0, Math.min(100, v.score));
    }
    out[clampString(k, 128)] = {
      score,
      note: clampString(v.note, 200),
    };
  }
  return out;
}

function sanitizeAssessmentPayload(
  workspaceId: string,
  asmt: Assessment,
  classId: string
) {
  const kategori: AssessmentCategory = VALID_ASSESSMENT_CATEGORIES.includes(asmt.kategori)
    ? asmt.kategori
    : 'Tugas';
  const kkm = Number.isFinite(asmt.kkm) ? Math.max(0, Math.min(100, asmt.kkm)) : 75;
  return {
    workspaceId,
    classId,
    judul: clampString(asmt.judul.trim(), 150) || 'Penilaian',
    kategori,
    tanggal: normalizeDateString(asmt.tanggal),
    kkm,
    scores: sanitizeGradeScores(asmt.scores),
  };
}

function sanitizeCoachingLogPayload(
  workspaceId: string,
  log: CoachingLog,
  classId: string,
  studentId: string
) {
  const jenis: WaliKelasCategory = VALID_WALI_KELAS_CATEGORIES.includes(log.jenis)
    ? log.jenis
    : 'Pembinaan';
  const status = log.status === 'Selesai' ? 'Selesai' : 'Proses';
  return {
    workspaceId,
    studentId,
    classId,
    tanggal: normalizeDateString(log.tanggal),
    jenis,
    permasalahan: clampString(log.permasalahan.trim(), 1000) || '-',
    akarMasalah: clampString(log.akarMasalah, 1000),
    solusi: clampString(log.solusi.trim(), 1000) || '-',
    tindakLanjut: clampString(log.tindakLanjut, 1000),
    status,
  };
}

function sanitizeWaliKelasAttendancePayload(
  workspaceId: string,
  session: WaliKelasAttendanceSession,
  classId: string
) {
  return {
    workspaceId,
    classId,
    date: normalizeDateString(session.date),
    note: clampString(session.note, 300),
    records: sanitizeAttendanceRecords(session.records),
  };
}

function sanitizeMenteePayload(workspaceId: string, mentee: MenteeStudent) {
  const gender: Gender = VALID_GENDERS.includes(mentee.jenisKelamin)
    ? mentee.jenisKelamin
    : 'L';
  const linked =
    mentee.linkedStudentId && ID_REGEX.test(mentee.linkedStudentId)
      ? clampString(mentee.linkedStudentId, 128)
      : '';
  return {
    workspaceId,
    linkedStudentId: linked,
    nis: clampString(mentee.nis, 50),
    nama: clampString(mentee.nama.trim(), 150) || 'Siswa Binaan',
    kelasLabel: clampString(mentee.kelasLabel.trim(), 80) || '-',
    jenisKelamin: gender,
    kontak: clampString(mentee.kontak, 100),
  };
}

function sanitizeGuruWaliLogPayload(
  workspaceId: string,
  log: GuruWaliLog,
  menteeId: string
) {
  const jenis: GuruWaliCategory = VALID_GURU_WALI_CATEGORIES.includes(log.jenis)
    ? log.jenis
    : 'Pembinaan Karakter';
  const status = log.status === 'Selesai' ? 'Selesai' : 'Pantau';
  return {
    workspaceId,
    menteeId,
    tanggal: normalizeDateString(log.tanggal),
    jenis,
    topik: clampString(log.topik.trim(), 1000) || '-',
    langkahPembinaan: clampString(log.langkahPembinaan.trim(), 1000) || '-',
    hasil: clampString(log.hasil, 1000),
    status,
  };
}

// ============================================================================
// Workspace Initialization (Automatic & Continuous, No Google OAuth Needed)
// ============================================================================
export async function ensureWorkspaceInitialized(
  workspaceId = DEFAULT_WORKSPACE_ID
): Promise<void> {
  const wsPath = `workspaces/${workspaceId}`;
  const wsRef = doc(firestore, 'workspaces', workspaceId);

  let snap;
  try {
    snap = await getDoc(wsRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, wsPath);
  }

  if (!snap.exists()) {
    try {
      await setDoc(wsRef, {
        id: workspaceId,
        app: 'DIGDAYA 1.0',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, wsPath);
    }
  }
}

// ============================================================================
// Real-time Firestore Subscription
// ============================================================================
export interface WorkspaceSyncMeta {
  hasSettingsDoc: boolean;
  hasAuthDoc: boolean;
}

export function subscribeWorkspaceDatabase(
  workspaceId: string,
  onData: (db: DigdayaDatabase, meta: WorkspaceSyncMeta) => void,
  onError: (err: Error) => void
): () => void {
  const base = createEmptyDatabase();

  let settingsState: SchoolSettings = { ...base.settings };
  let authState: AuthConfig = { ...base.auth };
  let hasSettingsDoc = false;
  let hasAuthDoc = false;
  let classesState: ClassRoom[] = [];
  let studentsState: Student[] = [];
  let attendanceState: AttendanceSession[] = [];
  let assessmentsState: Assessment[] = [];
  let waliLogsState: CoachingLog[] = [];
  let waliAttendanceState: WaliKelasAttendanceSession[] = [];
  let menteesState: MenteeStudent[] = [];
  let guruWaliLogsState: GuruWaliLog[] = [];

  const readyFlags = new Set<string>();
  const REQUIRED_KEYS = [
    'settings',
    'auth',
    'classes',
    'students',
    'attendanceSessions',
    'assessments',
    'waliKelasLogs',
    'waliKelasAttendanceSessions',
    'mentees',
    'guruWaliLogs',
  ];

  const emitIfReady = () => {
    if (readyFlags.size < REQUIRED_KEYS.length) return;
    const assembled: DigdayaDatabase = {
      schemaVersion: 1,
      initializedAt: base.initializedAt,
      lastSavedAt: new Date().toISOString(),
      settings: settingsState,
      auth: authState,
      classes: classesState,
      students: studentsState,
      attendanceSessions: attendanceState,
      assessments: assessmentsState,
      waliKelasLogs: waliLogsState,
      waliKelasAttendanceSessions: waliAttendanceState,
      mentees: menteesState,
      guruWaliLogs: guruWaliLogsState,
    };
    void saveDatabase(assembled);
    onData(assembled, { hasSettingsDoc, hasAuthDoc });
  };

  const handleListenerError = (
    err: unknown,
    op: OperationType,
    path: string
  ) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  const unsubscribers: Array<() => void> = [];

  // 1. Settings doc
  const settingsPath = `workspaces/${workspaceId}/config/settings`;
  unsubscribers.push(
    onSnapshot(
      doc(firestore, 'workspaces', workspaceId, 'config', 'settings'),
      (snap) => {
        hasSettingsDoc = snap.exists();
        if (snap.exists()) {
          const d = snap.data();
          settingsState = {
            instansi: String(d.instansi ?? ''),
            namaSekolah: String(d.namaSekolah ?? ''),
            npsn: String(d.npsn ?? ''),
            alamatSekolah: String(d.alamatSekolah ?? ''),
            teleponSekolah: String(d.teleponSekolah ?? ''),
            emailSekolah: String(d.emailSekolah ?? ''),
            kotaCetak: String(d.kotaCetak ?? ''),
            logoDataUrl: String(d.logoDataUrl ?? ''),
            namaGuru: String(d.namaGuru ?? ''),
            nipGuru: String(d.nipGuru ?? ''),
            mataPelajaran: String(d.mataPelajaran ?? ''),
            tahunAjaranAktif: String(d.tahunAjaranAktif ?? ''),
            namaKepalaSekolah: String(d.namaKepalaSekolah ?? ''),
            nipKepalaSekolah: String(d.nipKepalaSekolah ?? ''),
          };
        } else {
          settingsState = { ...base.settings };
        }
        readyFlags.add('settings');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.GET, settingsPath)
    )
  );

  // 2. Auth doc
  const authPath = `workspaces/${workspaceId}/config/auth`;
  unsubscribers.push(
    onSnapshot(
      doc(firestore, 'workspaces', workspaceId, 'config', 'auth'),
      (snap) => {
        hasAuthDoc = snap.exists();
        if (snap.exists()) {
          const d = snap.data();
          authState = {
            username: String(d.username ?? 'guru'),
            password: String(d.password ?? '123456'),
            isDefault: Boolean(d.isDefault),
            updatedAt: timestampToIso(d.updatedAt),
          };
        } else {
          authState = { ...base.auth };
        }
        readyFlags.add('auth');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.GET, authPath)
    )
  );

  // 3. Classes
  const classesPath = `workspaces/${workspaceId}/classes`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'classes'),
        where('workspaceId', '==', workspaceId),
        limit(200)
      ),
      (snap) => {
        classesState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            nama: String(data.nama ?? ''),
            tingkat: String(data.tingkat ?? ''),
            mataPelajaran: String(data.mataPelajaran ?? ''),
            tahunAjaran: String(data.tahunAjaran ?? ''),
            keterangan: String(data.keterangan ?? ''),
            isWaliKelas: Boolean(data.isWaliKelas),
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('classes');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, classesPath)
    )
  );

  // 4. Students
  const studentsPath = `workspaces/${workspaceId}/students`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'students'),
        where('workspaceId', '==', workspaceId),
        limit(1500)
      ),
      (snap) => {
        studentsState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            classId: String(data.classId ?? ''),
            nis: String(data.nis ?? ''),
            nama: String(data.nama ?? ''),
            jenisKelamin: data.jenisKelamin === 'P' ? 'P' : 'L',
            kontak: String(data.kontak ?? ''),
            catatan: String(data.catatan ?? ''),
            orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 0,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('students');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, studentsPath)
    )
  );

  // 5. Attendance Sessions
  const attendancePath = `workspaces/${workspaceId}/attendanceSessions`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'attendanceSessions'),
        where('workspaceId', '==', workspaceId),
        limit(1000)
      ),
      (snap) => {
        attendanceState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            classId: String(data.classId ?? ''),
            date: String(data.date ?? ''),
            pertemuanKe: String(data.pertemuanKe ?? ''),
            materi: String(data.materi ?? ''),
            records: (data.records as Record<string, AttendanceRecord>) || {},
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('attendanceSessions');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, attendancePath)
    )
  );

  // 6. Assessments
  const assessmentsPath = `workspaces/${workspaceId}/assessments`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'assessments'),
        where('workspaceId', '==', workspaceId),
        limit(500)
      ),
      (snap) => {
        assessmentsState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            classId: String(data.classId ?? ''),
            judul: String(data.judul ?? ''),
            kategori: (data.kategori as AssessmentCategory) || 'Tugas',
            tanggal: String(data.tanggal ?? ''),
            kkm: typeof data.kkm === 'number' ? data.kkm : 75,
            scores: (data.scores as Record<string, GradeItem>) || {},
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('assessments');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, assessmentsPath)
    )
  );

  // 7. Wali Kelas Logs
  const waliPath = `workspaces/${workspaceId}/waliKelasLogs`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'waliKelasLogs'),
        where('workspaceId', '==', workspaceId),
        limit(1000)
      ),
      (snap) => {
        waliLogsState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            studentId: String(data.studentId ?? ''),
            classId: String(data.classId ?? ''),
            tanggal: String(data.tanggal ?? ''),
            jenis: (data.jenis as WaliKelasCategory) || 'Pembinaan',
            permasalahan: String(data.permasalahan ?? ''),
            akarMasalah: String(data.akarMasalah ?? ''),
            solusi: String(data.solusi ?? ''),
            tindakLanjut: String(data.tindakLanjut ?? ''),
            status: data.status === 'Selesai' ? 'Selesai' : 'Proses',
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('waliKelasLogs');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, waliPath)
    )
  );

  // 7b. Wali Kelas Attendance Sessions
  const waliAttPath = `workspaces/${workspaceId}/waliKelasAttendanceSessions`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'waliKelasAttendanceSessions'),
        where('workspaceId', '==', workspaceId),
        limit(1000)
      ),
      (snap) => {
        waliAttendanceState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            classId: String(data.classId ?? ''),
            date: String(data.date ?? ''),
            note: String(data.note ?? ''),
            records: (data.records as Record<string, AttendanceRecord>) || {},
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('waliKelasAttendanceSessions');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, waliAttPath)
    )
  );

  // 8. Mentees
  const menteesPath = `workspaces/${workspaceId}/mentees`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'mentees'),
        where('workspaceId', '==', workspaceId),
        limit(500)
      ),
      (snap) => {
        menteesState = snap.docs.map((d) => {
          const data = d.data();
          const linked =
            typeof data.linkedStudentId === 'string' && data.linkedStudentId
              ? data.linkedStudentId
              : undefined;
          return {
            id: d.id,
            ...(linked ? { linkedStudentId: linked } : {}),
            nis: String(data.nis ?? ''),
            nama: String(data.nama ?? ''),
            kelasLabel: String(data.kelasLabel ?? ''),
            jenisKelamin: data.jenisKelamin === 'P' ? 'P' : 'L',
            kontak: String(data.kontak ?? ''),
            createdAt: timestampToIso(data.createdAt),
          };
        });
        readyFlags.add('mentees');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, menteesPath)
    )
  );

  // 9. Guru Wali Logs
  const gwPath = `workspaces/${workspaceId}/guruWaliLogs`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'workspaces', workspaceId, 'guruWaliLogs'),
        where('workspaceId', '==', workspaceId),
        limit(1000)
      ),
      (snap) => {
        guruWaliLogsState = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            menteeId: String(data.menteeId ?? ''),
            tanggal: String(data.tanggal ?? ''),
            jenis: (data.jenis as GuruWaliCategory) || 'Pembinaan Karakter',
            topik: String(data.topik ?? ''),
            langkahPembinaan: String(data.langkahPembinaan ?? ''),
            hasil: String(data.hasil ?? ''),
            status: data.status === 'Selesai' ? 'Selesai' : 'Pantau',
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        readyFlags.add('guruWaliLogs');
        emitIfReady();
      },
      (err) => handleListenerError(err, OperationType.LIST, gwPath)
    )
  );

  return () => {
    unsubscribers.forEach((fn) => fn());
  };
}

// ============================================================================
// Chunked Atomic Diff Sync to Firestore
// ============================================================================
interface BatchOp {
  type: 'set' | 'update' | 'delete';
  ref: DocumentReference;
  data?: Record<string, unknown>;
  path: string;
}

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function commitBatchOperations(ops: BatchOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      if (op.type === 'set' && op.data) {
        batch.set(op.ref, op.data);
      } else if (op.type === 'update' && op.data) {
        batch.update(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, chunk[0]?.path || 'workspaces/batch');
    }
  }
}

export async function persistWorkspaceChanges(
  workspaceId: string,
  prevDb: DigdayaDatabase,
  nextDb: DigdayaDatabase,
  meta: WorkspaceSyncMeta
): Promise<DigdayaDatabase> {
  await ensureWorkspaceInitialized(workspaceId);

  const compressedLogo = await compressLogoDataUrl(nextDb.settings.logoDataUrl);
  const preparedNext: DigdayaDatabase = {
    ...nextDb,
    settings: {
      ...nextDb.settings,
      logoDataUrl: compressedLogo,
    },
  };

  const classIdMap = new Map<string, string>();
  const studentIdMap = new Map<string, string>();
  const menteeIdMap = new Map<string, string>();

  const sanitizedClasses: ClassRoom[] = preparedNext.classes.map((c) => {
    const newId = sanitizeId(c.id, 'cls');
    classIdMap.set(c.id, newId);
    return { ...c, id: newId };
  });

  const validClassIds = new Set(sanitizedClasses.map((c) => c.id));

  const sanitizedStudents: Student[] = preparedNext.students
    .filter((s) => validClassIds.has(classIdMap.get(s.classId) || s.classId))
    .map((s) => {
      const newId = sanitizeId(s.id, 'std');
      const mappedClassId = classIdMap.get(s.classId) || s.classId;
      studentIdMap.set(s.id, newId);
      return { ...s, id: newId, classId: mappedClassId };
    });

  const validStudentIds = new Set(sanitizedStudents.map((s) => s.id));

  const sanitizedSessions: AttendanceSession[] = preparedNext.attendanceSessions
    .filter((a) => validClassIds.has(classIdMap.get(a.classId) || a.classId))
    .map((a) => ({
      ...a,
      id: sanitizeId(a.id, 'abs'),
      classId: classIdMap.get(a.classId) || a.classId,
    }));

  const sanitizedAssessments: Assessment[] = preparedNext.assessments
    .filter((a) => validClassIds.has(classIdMap.get(a.classId) || a.classId))
    .map((a) => ({
      ...a,
      id: sanitizeId(a.id, 'nli'),
      classId: classIdMap.get(a.classId) || a.classId,
    }));

  const sanitizedWaliLogs: CoachingLog[] = preparedNext.waliKelasLogs
    .filter(
      (w) =>
        validClassIds.has(classIdMap.get(w.classId) || w.classId) &&
        validStudentIds.has(studentIdMap.get(w.studentId) || w.studentId)
    )
    .map((w) => ({
      ...w,
      id: sanitizeId(w.id, 'wk'),
      classId: classIdMap.get(w.classId) || w.classId,
      studentId: studentIdMap.get(w.studentId) || w.studentId,
    }));

  const sanitizedWaliAttendance: WaliKelasAttendanceSession[] = (
    preparedNext.waliKelasAttendanceSessions || []
  )
    .filter((w) => validClassIds.has(classIdMap.get(w.classId) || w.classId))
    .map((w) => ({
      ...w,
      id: sanitizeId(w.id, 'wka'),
      classId: classIdMap.get(w.classId) || w.classId,
    }));

  const sanitizedMentees: MenteeStudent[] = preparedNext.mentees.map((m) => {
    const newId = sanitizeId(m.id, 'binaan');
    menteeIdMap.set(m.id, newId);
    const mappedLinked = m.linkedStudentId
      ? studentIdMap.get(m.linkedStudentId) || m.linkedStudentId
      : undefined;
    return {
      ...m,
      id: newId,
      ...(mappedLinked && validStudentIds.has(mappedLinked)
        ? { linkedStudentId: mappedLinked }
        : {}),
    };
  });

  const validMenteeIds = new Set(sanitizedMentees.map((m) => m.id));

  const sanitizedGuruWaliLogs: GuruWaliLog[] = preparedNext.guruWaliLogs
    .filter((g) => validMenteeIds.has(menteeIdMap.get(g.menteeId) || g.menteeId))
    .map((g) => ({
      ...g,
      id: sanitizeId(g.id, 'gw'),
      menteeId: menteeIdMap.get(g.menteeId) || g.menteeId,
    }));

  const finalNextDb: DigdayaDatabase = {
    ...preparedNext,
    classes: sanitizedClasses,
    students: sanitizedStudents,
    attendanceSessions: sanitizedSessions,
    assessments: sanitizedAssessments,
    waliKelasLogs: sanitizedWaliLogs,
    waliKelasAttendanceSessions: sanitizedWaliAttendance,
    mentees: sanitizedMentees,
    guruWaliLogs: sanitizedGuruWaliLogs,
  };

  const createOrUpdateOps: BatchOp[] = [];
  const deleteOps: BatchOp[] = [];

  // 1. Settings diff
  const prevSettingsPayload = sanitizeSettingsPayload(workspaceId, prevDb.settings);
  const nextSettingsPayload = sanitizeSettingsPayload(workspaceId, finalNextDb.settings);
  const settingsRef = doc(firestore, 'workspaces', workspaceId, 'config', 'settings');
  const settingsPath = `workspaces/${workspaceId}/config/settings`;

  if (!meta.hasSettingsDoc) {
    createOrUpdateOps.push({
      type: 'set',
      ref: settingsRef,
      path: settingsPath,
      data: {
        ...nextSettingsPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  } else if (!stableEqual(prevSettingsPayload, nextSettingsPayload)) {
    const { workspaceId: _omitWs, ...mutableSettings } = nextSettingsPayload;
    void _omitWs;
    createOrUpdateOps.push({
      type: 'update',
      ref: settingsRef,
      path: settingsPath,
      data: {
        ...mutableSettings,
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 2. Auth diff
  const prevAuthPayload = sanitizeAuthPayload(workspaceId, prevDb.auth);
  const nextAuthPayload = sanitizeAuthPayload(workspaceId, finalNextDb.auth);
  const authRef = doc(firestore, 'workspaces', workspaceId, 'config', 'auth');
  const authPath = `workspaces/${workspaceId}/config/auth`;

  if (!meta.hasAuthDoc) {
    createOrUpdateOps.push({
      type: 'set',
      ref: authRef,
      path: authPath,
      data: {
        ...nextAuthPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  } else if (!stableEqual(prevAuthPayload, nextAuthPayload)) {
    const { workspaceId: _omitWs, ...mutableAuth } = nextAuthPayload;
    void _omitWs;
    createOrUpdateOps.push({
      type: 'update',
      ref: authRef,
      path: authPath,
      data: {
        ...mutableAuth,
        updatedAt: serverTimestamp(),
      },
    });
  }

  // Helper to diff any collection
  function diffCollection<T extends { id: string }>(
    colName: string,
    prevList: T[],
    nextList: T[],
    buildPayload: (item: T) => Record<string, unknown>,
    immutableKeys: string[]
  ) {
    const prevMap = new Map(prevList.map((item) => [item.id, item]));
    const nextMap = new Map(nextList.map((item) => [item.id, item]));

    for (const nextItem of nextList) {
      const prevItem = prevMap.get(nextItem.id);
      const docRef = doc(firestore, 'workspaces', workspaceId, colName, nextItem.id);
      const docPath = `workspaces/${workspaceId}/${colName}/${nextItem.id}`;
      const nextPayload = buildPayload(nextItem);

      if (!prevItem) {
        createOrUpdateOps.push({
          type: 'set',
          ref: docRef,
          path: docPath,
          data: {
            ...nextPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      } else {
        const prevPayload = buildPayload(prevItem);
        const immutableChanged = immutableKeys.some(
          (k) => !stableEqual(prevPayload[k], nextPayload[k])
        );

        if (immutableChanged) {
          deleteOps.push({ type: 'delete', ref: docRef, path: docPath });
          createOrUpdateOps.push({
            type: 'set',
            ref: docRef,
            path: docPath,
            data: {
              ...nextPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        } else if (!stableEqual(prevPayload, nextPayload)) {
          const updateData: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          for (const key of Object.keys(nextPayload)) {
            if (!immutableKeys.includes(key) && !stableEqual(prevPayload[key], nextPayload[key])) {
              updateData[key] = nextPayload[key];
            }
          }
          createOrUpdateOps.push({
            type: 'update',
            ref: docRef,
            path: docPath,
            data: updateData,
          });
        }
      }
    }

    for (const prevItem of prevList) {
      if (!nextMap.has(prevItem.id)) {
        deleteOps.push({
          type: 'delete',
          ref: doc(firestore, 'workspaces', workspaceId, colName, prevItem.id),
          path: `workspaces/${workspaceId}/${colName}/${prevItem.id}`,
        });
      }
    }
  }

  diffCollection(
    'classes',
    prevDb.classes,
    finalNextDb.classes,
    (c) => sanitizeClassPayload(workspaceId, c),
    ['workspaceId']
  );
  diffCollection(
    'students',
    prevDb.students,
    finalNextDb.students,
    (s) => sanitizeStudentPayload(workspaceId, s, s.classId),
    ['workspaceId', 'classId']
  );
  diffCollection(
    'attendanceSessions',
    prevDb.attendanceSessions,
    finalNextDb.attendanceSessions,
    (a) => sanitizeAttendancePayload(workspaceId, a, a.classId),
    ['workspaceId', 'classId']
  );
  diffCollection(
    'assessments',
    prevDb.assessments,
    finalNextDb.assessments,
    (a) => sanitizeAssessmentPayload(workspaceId, a, a.classId),
    ['workspaceId', 'classId']
  );
  diffCollection(
    'waliKelasLogs',
    prevDb.waliKelasLogs,
    finalNextDb.waliKelasLogs,
    (w) => sanitizeCoachingLogPayload(workspaceId, w, w.classId, w.studentId),
    ['workspaceId', 'classId']
  );
  diffCollection(
    'waliKelasAttendanceSessions',
    prevDb.waliKelasAttendanceSessions || [],
    finalNextDb.waliKelasAttendanceSessions,
    (w) => sanitizeWaliKelasAttendancePayload(workspaceId, w, w.classId),
    ['workspaceId', 'classId']
  );
  diffCollection(
    'mentees',
    prevDb.mentees,
    finalNextDb.mentees,
    (m) => sanitizeMenteePayload(workspaceId, m),
    ['workspaceId']
  );
  diffCollection(
    'guruWaliLogs',
    prevDb.guruWaliLogs,
    finalNextDb.guruWaliLogs,
    (g) => sanitizeGuruWaliLogPayload(workspaceId, g, g.menteeId),
    ['workspaceId']
  );

  if (deleteOps.length > 0) {
    await commitBatchOperations(deleteOps.reverse());
  }
  if (createOrUpdateOps.length > 0) {
    await commitBatchOperations(createOrUpdateOps);
  }

  return await saveDatabase(finalNextDb);
}

// ============================================================================
// Bootstrap Workspace on First Connection (Migrates Local Data if Present)
// ============================================================================
const BOOTSTRAP_FLAG_KEY = 'digdaya_workspace_bootstrapped_v1';

export async function bootstrapWorkspaceIfEmpty(
  workspaceId: string,
  cloudDb: DigdayaDatabase,
  meta: WorkspaceSyncMeta
): Promise<boolean> {
  const cloudHasData =
    meta.hasSettingsDoc ||
    meta.hasAuthDoc ||
    cloudDb.classes.length > 0 ||
    cloudDb.students.length > 0 ||
    cloudDb.mentees.length > 0;

  if (cloudHasData) {
    try {
      localStorage.setItem(BOOTSTRAP_FLAG_KEY, 'true');
    } catch {
      // Ignore
    }
    return false;
  }

  const localDb = await loadDatabase();
  const hasMeaningfulLocal =
    Boolean(localDb.settings.namaSekolah) ||
    Boolean(localDb.settings.namaGuru) ||
    Boolean(localDb.settings.logoDataUrl) ||
    !localDb.auth.isDefault ||
    localDb.classes.length > 0 ||
    localDb.mentees.length > 0;

  const seedDb = hasMeaningfulLocal ? localDb : createEmptyDatabase();
  await persistWorkspaceChanges(workspaceId, cloudDb, seedDb, meta);
  try {
    localStorage.setItem(BOOTSTRAP_FLAG_KEY, 'true');
  } catch {
    // Ignore
  }
  return true;
}
