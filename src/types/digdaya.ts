export type Gender = 'L' | 'P';

export type AttendanceStatus = 'H' | 'S' | 'I' | 'D' | 'A';

export type AssessmentCategory =
  | 'Tugas'
  | 'Ulangan Harian'
  | 'PTS'
  | 'PAS'
  | 'Praktik'
  | 'Proyek'
  | 'Lainnya';

export type WaliKelasCategory = 'Pembinaan' | 'Pembimbingan' | 'Problem Solving';

export type GuruWaliCategory =
  | 'Pembinaan Karakter'
  | 'Pembimbingan Akademik'
  | 'Problem Solving';

export interface SchoolSettings {
  instansi: string;
  namaSekolah: string;
  npsn: string;
  alamatSekolah: string;
  teleponSekolah: string;
  emailSekolah: string;
  kotaCetak: string;
  logoDataUrl: string;
  namaGuru: string;
  nipGuru: string;
  mataPelajaran: string;
  tahunAjaranAktif: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
}

export interface AuthConfig {
  username: string;
  password: string;
  isDefault: boolean;
  updatedAt: string;
}

export interface ClassRoom {
  id: string;
  nama: string;
  tingkat: string;
  mataPelajaran: string;
  tahunAjaran: string;
  keterangan: string;
  isWaliKelas?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  classId: string;
  nis: string;
  nama: string;
  jenisKelamin: Gender;
  kontak: string;
  catatan: string;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  status: AttendanceStatus;
  note: string;
}

export interface AttendanceSession {
  id: string;
  classId: string;
  date: string;
  pertemuanKe: string;
  materi: string;
  records: Record<string, AttendanceRecord>;
  createdAt: string;
  updatedAt: string;
}

export interface WaliKelasAttendanceSession {
  id: string;
  classId: string;
  date: string;
  note: string;
  records: Record<string, AttendanceRecord>;
  createdAt: string;
  updatedAt: string;
}

export interface GradeItem {
  score: number | null;
  note: string;
}

export interface Assessment {
  id: string;
  classId: string;
  judul: string;
  kategori: AssessmentCategory;
  tanggal: string;
  kkm: number;
  scores: Record<string, GradeItem>;
  createdAt: string;
  updatedAt: string;
}

export interface CoachingLog {
  id: string;
  studentId: string;
  classId: string;
  tanggal: string;
  jenis: WaliKelasCategory;
  permasalahan: string;
  akarMasalah: string;
  solusi: string;
  tindakLanjut: string;
  status: 'Proses' | 'Selesai';
  createdAt: string;
  updatedAt: string;
}

export interface MenteeStudent {
  id: string;
  linkedStudentId?: string;
  nis: string;
  nama: string;
  kelasLabel: string;
  jenisKelamin: Gender;
  kontak: string;
  createdAt: string;
}

export interface GuruWaliLog {
  id: string;
  menteeId: string;
  tanggal: string;
  jenis: GuruWaliCategory;
  topik: string;
  langkahPembinaan: string;
  hasil: string;
  status: 'Pantau' | 'Selesai';
  createdAt: string;
  updatedAt: string;
}

export interface DigdayaDatabase {
  schemaVersion: number;
  initializedAt: string;
  lastSavedAt: string;
  settings: SchoolSettings;
  auth: AuthConfig;
  classes: ClassRoom[];
  students: Student[];
  attendanceSessions: AttendanceSession[];
  assessments: Assessment[];
  waliKelasLogs: CoachingLog[];
  waliKelasAttendanceSessions: WaliKelasAttendanceSession[];
  mentees: MenteeStudent[];
  guruWaliLogs: GuruWaliLog[];
}

export type ModuleKey =
  | 'dashboard'
  | 'kelas'
  | 'absensi'
  | 'penilaian'
  | 'wali-kelas'
  | 'guru-wali'
  | 'pengaturan';
