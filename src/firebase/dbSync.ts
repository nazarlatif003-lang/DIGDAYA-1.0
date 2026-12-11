import { User } from 'firebase/auth';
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
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Assessment,
  AssessmentCategory,
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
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
  WaliKelasCategory,
} from '../types/digdaya';
import { createEmptyDatabase, generateId, loadDatabase, saveDatabase } from '../utils/storage';
import { firestore, handleFirestoreError, OperationType } from './config';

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

function sanitizeSettingsPayload(uid: string, settings: SchoolSettings) {
  return {
    ownerId: uid,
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

function sanitizeClassPayload(uid: string, cls: ClassRoom) {
  return {
    ownerId: uid,
    nama: clampString(cls.nama.trim(), 100) || 'Kelas',
    tingkat: clampString(cls.tingkat, 60),
    mataPelajaran: clampString(cls.mataPelajaran, 120),
    tahunAjaran: clampString(cls.tahunAjaran, 40),
    keterangan: clampString(cls.keterangan, 300),
    isWaliKelas: Boolean(cls.isWaliKelas),
  };
}

function sanitizeStudentPayload(uid: string, student: Student, classId: string) {
  const gender: Gender = VALID_GENDERS.includes(student.jenisKelamin)
    ? student.jenisKelamin
    : 'L';
  const orderIdx = Number.isFinite(student.orderIndex)
    ? Math.max(0, Math.min(10000, Math.trunc(student.orderIndex)))
    : 0;
  return {
    ownerId: uid,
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
  uid: string,
  session: AttendanceSession,
  classId: string
) {
  return {
    ownerId: uid,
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
  uid: string,
  asmt: Assessment,
  classId: string
) {
  const kategori: AssessmentCategory = VALID_ASSESSMENT_CATEGORIES.includes(asmt.kategori)
    ? asmt.kategori
    : 'Tugas';
  const kkm = Number.isFinite(asmt.kkm) ? Math.max(0, Math.min(100, asmt.kkm)) : 75;
  return {
    ownerId: uid,
    classId,
    judul: clampString(asmt.judul.trim(), 150) || 'Penilaian',
    kategori,
    tanggal: normalizeDateString(asmt.tanggal),
    kkm,
    scores: sanitizeGradeScores(asmt.scores),
  };
}

function sanitizeCoachingLogPayload(
  uid: string,
  log: CoachingLog,
  classId: string,
  studentId: string
) {
  const jenis: WaliKelasCategory = VALID_WALI_KELAS_CATEGORIES.includes(log.jenis)
    ? log.jenis
    : 'Pembinaan';
  const status = log.status === 'Selesai' ? 'Selesai' : 'Proses';
  return {
    ownerId: uid,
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

function sanitizeMenteePayload(uid: string, mentee: MenteeStudent) {
  const gender: Gender = VALID_GENDERS.includes(mentee.jenisKelamin)
    ? mentee.jenisKelamin
    : 'L';
  const linked =
    mentee.linkedStudentId && ID_REGEX.test(mentee.linkedStudentId)
      ? clampString(mentee.linkedStudentId, 128)
      : '';
  return {
    ownerId: uid,
    linkedStudentId: linked,
    nis: clampString(mentee.nis, 50),
    nama: clampString(mentee.nama.trim(), 150) || 'Siswa Binaan',
    kelasLabel: clampString(mentee.kelasLabel.trim(), 80) || '-',
    jenisKelamin: gender,
    kontak: clampString(mentee.kontak, 100),
  };
}

function sanitizeGuruWaliLogPayload(
  uid: string,
  log: GuruWaliLog,
  menteeId: string
) {
  const jenis: GuruWaliCategory = VALID_GURU_WALI_CATEGORIES.includes(log.jenis)
    ? log.jenis
    : 'Pembinaan Karakter';
  const status = log.status === 'Selesai' ? 'Selesai' : 'Pantau';
  return {
    ownerId: uid,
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
// User Profile Initialization
// ============================================================================
export async function ensureUserProfile(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(firestore, 'users', user.uid);
  const email = clampString(user.email || '', 254);
  const displayName = clampString(user.displayName || '', 120);
  const photoURL = clampString(user.photoURL || '', 500);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  try {
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data() as {
        email?: string;
        displayName?: string;
        photoURL?: string;
      };
      if (
        existing.email !== email ||
        existing.displayName !== displayName ||
        existing.photoURL !== photoURL
      ) {
        await updateDoc(userRef, {
          email,
          displayName,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

// ============================================================================
// Real-time Firestore Subscription (Auth-gated & Bounded)
// ============================================================================
export interface CloudDbMeta {
  hasSettingsDoc: boolean;
}

export function subscribeUserDatabase(
  uid: string,
  onData: (db: DigdayaDatabase, meta: CloudDbMeta) => void,
  onError: (err: Error) => void
): () => void {
  const base = createEmptyDatabase();

  let settingsState: SchoolSettings = { ...base.settings };
  let hasSettingsDoc = false;
  let classesState: ClassRoom[] = [];
  let studentsState: Student[] = [];
  let attendanceState: AttendanceSession[] = [];
  let assessmentsState: Assessment[] = [];
  let waliLogsState: CoachingLog[] = [];
  let menteesState: MenteeStudent[] = [];
  let guruWaliLogsState: GuruWaliLog[] = [];

  const readyFlags = new Set<string>();
  const REQUIRED_KEYS = [
    'settings',
    'classes',
    'students',
    'attendanceSessions',
    'assessments',
    'waliKelasLogs',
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
      auth: base.auth,
      classes: classesState,
      students: studentsState,
      attendanceSessions: attendanceState,
      assessments: assessmentsState,
      waliKelasLogs: waliLogsState,
      mentees: menteesState,
      guruWaliLogs: guruWaliLogsState,
    };
    void saveDatabase(assembled);
    onData(assembled, { hasSettingsDoc });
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
  const settingsPath = `users/${uid}/settings/main`;
  unsubscribers.push(
    onSnapshot(
      doc(firestore, 'users', uid, 'settings', 'main'),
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

  // 2. Classes
  const classesPath = `users/${uid}/classes`;
  unsubscribers.push(
    onSnapshot(
      query(collection(firestore, 'users', uid, 'classes'), where('ownerId', '==', uid), limit(200)),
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

  // 3. Students
  const studentsPath = `users/${uid}/students`;
  unsubscribers.push(
    onSnapshot(
      query(collection(firestore, 'users', uid, 'students'), where('ownerId', '==', uid), limit(1500)),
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

  // 4. Attendance Sessions
  const attendancePath = `users/${uid}/attendanceSessions`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'users', uid, 'attendanceSessions'),
        where('ownerId', '==', uid),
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

  // 5. Assessments
  const assessmentsPath = `users/${uid}/assessments`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'users', uid, 'assessments'),
        where('ownerId', '==', uid),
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

  // 6. Wali Kelas Logs
  const waliPath = `users/${uid}/waliKelasLogs`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'users', uid, 'waliKelasLogs'),
        where('ownerId', '==', uid),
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

  // 7. Mentees
  const menteesPath = `users/${uid}/mentees`;
  unsubscribers.push(
    onSnapshot(
      query(collection(firestore, 'users', uid, 'mentees'), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        menteesState = snap.docs.map((d) => {
          const data = d.data();
          const linked = typeof data.linkedStudentId === 'string' && data.linkedStudentId ? data.linkedStudentId : undefined;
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

  // 8. Guru Wali Logs
  const gwPath = `users/${uid}/guruWaliLogs`;
  unsubscribers.push(
    onSnapshot(
      query(
        collection(firestore, 'users', uid, 'guruWaliLogs'),
        where('ownerId', '==', uid),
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
      handleFirestoreError(err, OperationType.WRITE, chunk[0]?.path || `users/batch`);
    }
  }
}

export async function persistDatabaseChanges(
  uid: string,
  prevDb: DigdayaDatabase,
  nextDb: DigdayaDatabase,
  hasSettingsDoc: boolean
): Promise<DigdayaDatabase> {
  // Compress logo if needed before persisting to Firestore (1MB document limit guard)
  const compressedLogo = await compressLogoDataUrl(nextDb.settings.logoDataUrl);
  const preparedNext: DigdayaDatabase = {
    ...nextDb,
    settings: {
      ...nextDb.settings,
      logoDataUrl: compressedLogo,
    },
  };

  // Remap IDs cleanly in case of legacy JSON restore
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

  const sanitizedMentees: MenteeStudent[] = preparedNext.mentees.map((m) => {
    const newId = sanitizeId(m.id, 'binaan');
    menteeIdMap.set(m.id, newId);
    const mappedLinked = m.linkedStudentId
      ? studentIdMap.get(m.linkedStudentId) || m.linkedStudentId
      : undefined;
    return {
      ...m,
      id: newId,
      ...(mappedLinked && validStudentIds.has(mappedLinked) ? { linkedStudentId: mappedLinked } : {}),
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
    mentees: sanitizedMentees,
    guruWaliLogs: sanitizedGuruWaliLogs,
  };

  const createOrUpdateOps: BatchOp[] = [];
  const deleteOps: BatchOp[] = [];

  // 1. Settings diff
  const prevSettingsPayload = sanitizeSettingsPayload(uid, prevDb.settings);
  const nextSettingsPayload = sanitizeSettingsPayload(uid, finalNextDb.settings);
  const settingsRef = doc(firestore, 'users', uid, 'settings', 'main');
  const settingsPath = `users/${uid}/settings/main`;

  if (!hasSettingsDoc) {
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
    const { ownerId: _omitOwner, ...mutableSettings } = nextSettingsPayload;
    void _omitOwner;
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
      const docRef = doc(firestore, 'users', uid, colName, nextItem.id);
      const docPath = `users/${uid}/${colName}/${nextItem.id}`;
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
          // If an immutable relational key (like classId) changed during restore, recreate atomically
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
          ref: doc(firestore, 'users', uid, colName, prevItem.id),
          path: `users/${uid}/${colName}/${prevItem.id}`,
        });
      }
    }
  }

  // Order creates parent -> child so existsAfter() always succeeds in batches
  diffCollection(
    'classes',
    prevDb.classes,
    finalNextDb.classes,
    (c) => sanitizeClassPayload(uid, c),
    ['ownerId']
  );
  diffCollection(
    'students',
    prevDb.students,
    finalNextDb.students,
    (s) => sanitizeStudentPayload(uid, s, s.classId),
    ['ownerId', 'classId']
  );
  diffCollection(
    'attendanceSessions',
    prevDb.attendanceSessions,
    finalNextDb.attendanceSessions,
    (a) => sanitizeAttendancePayload(uid, a, a.classId),
    ['ownerId', 'classId']
  );
  diffCollection(
    'assessments',
    prevDb.assessments,
    finalNextDb.assessments,
    (a) => sanitizeAssessmentPayload(uid, a, a.classId),
    ['ownerId', 'classId']
  );
  diffCollection(
    'waliKelasLogs',
    prevDb.waliKelasLogs,
    finalNextDb.waliKelasLogs,
    (w) => sanitizeCoachingLogPayload(uid, w, w.classId, w.studentId),
    ['ownerId', 'classId']
  );
  diffCollection(
    'mentees',
    prevDb.mentees,
    finalNextDb.mentees,
    (m) => sanitizeMenteePayload(uid, m),
    ['ownerId']
  );
  diffCollection(
    'guruWaliLogs',
    prevDb.guruWaliLogs,
    finalNextDb.guruWaliLogs,
    (g) => sanitizeGuruWaliLogPayload(uid, g, g.menteeId),
    ['ownerId']
  );

  // Execute deletes first (if any), then creates/updates so parent->child order is strict
  if (deleteOps.length > 0) {
    await commitBatchOperations(deleteOps.reverse());
  }
  if (createOrUpdateOps.length > 0) {
    await commitBatchOperations(createOrUpdateOps);
  }

  // Mirror locally as cache
  return await saveDatabase(finalNextDb);
}

// ============================================================================
// One-time Migration from Local IndexedDB if Cloud is Empty
// ============================================================================
const MIGRATED_KEY_PREFIX = 'digdaya_cloud_migrated_v1_';

export async function migrateLocalDatabaseIfEmpty(
  uid: string,
  cloudDb: DigdayaDatabase,
  hasSettingsDoc: boolean
): Promise<boolean> {
  const migrationFlag = `${MIGRATED_KEY_PREFIX}${uid}`;
  try {
    if (localStorage.getItem(migrationFlag) === 'true') {
      return false;
    }
  } catch {
    // Ignore storage read failure
  }

  const cloudHasData =
    hasSettingsDoc ||
    cloudDb.classes.length > 0 ||
    cloudDb.students.length > 0 ||
    cloudDb.mentees.length > 0;

  if (cloudHasData) {
    try {
      localStorage.setItem(migrationFlag, 'true');
    } catch {
      // Ignore
    }
    return false;
  }

  const localDb = await loadDatabase();
  const hasMeaningfulLocalData =
    Boolean(localDb.settings.namaSekolah) ||
    Boolean(localDb.settings.namaGuru) ||
    Boolean(localDb.settings.logoDataUrl) ||
    localDb.classes.length > 0 ||
    localDb.mentees.length > 0;

  if (!hasMeaningfulLocalData) {
    try {
      localStorage.setItem(migrationFlag, 'true');
    } catch {
      // Ignore
    }
    return false;
  }

  await persistDatabaseChanges(uid, cloudDb, localDb, hasSettingsDoc);
  try {
    localStorage.setItem(migrationFlag, 'true');
  } catch {
    // Ignore
  }
  return true;
}
