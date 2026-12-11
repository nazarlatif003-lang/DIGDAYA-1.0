/**
 * Security Rule Verification Suite — DIGDAYA 1.0
 * Documents the Dirty Dozen adversarial test payloads expected to fail with PERMISSION_DENIED
 * against `firestore.rules`.
 */

export interface DirtyDozenCase {
  id: string;
  title: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    title: 'Identity Spoofing on User Profile',
    path: 'users/victimUid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Authenticated attackerUid cannot create or hijack victimUid profile.',
  },
  {
    id: 'DD-02',
    title: 'Email Unverified Write',
    path: 'users/userA/classes/cls_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerifiedUser() requires request.auth.token.email_verified == true.',
  },
  {
    id: 'DD-03',
    title: 'Ghost / Shadow Field Injection',
    path: 'users/userA/classes/cls_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'data.keys().hasOnly(...) rejects unexpected fields like isAdmin or role.',
  },
  {
    id: 'DD-04',
    title: 'Cross-Tenant Subcollection Read/List',
    path: 'users/victimUid/students',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'isOwner(userId) and resource.data.ownerId == request.auth.uid block cross-user queries.',
  },
  {
    id: 'DD-05',
    title: 'OwnerId Hijack on Update',
    path: 'users/userA/classes/cls_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == existing().ownerId and affectedKeys().hasOnly(...) block ownerId changes.',
  },
  {
    id: 'DD-06',
    title: 'Client Timestamp Forgery',
    path: 'users/userA/students/std_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time rejects forged client timestamps.',
  },
  {
    id: 'DD-07',
    title: 'Immortal createdAt Tampering',
    path: 'users/userA/classes/cls_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == existing().createdAt prevents modifying creation time.',
  },
  {
    id: 'DD-08',
    title: 'ID Poisoning (Invalid Chars / Oversized ID)',
    path: 'users/userA/classes/invalid$id..long',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(classId) enforces ^[a-zA-Z0-9_-]+$ and length <= 128.',
  },
  {
    id: 'DD-09',
    title: 'Orphaned Student Creation',
    path: 'users/userA/students/std_orphan',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'hasClassAfter(userId, incoming().classId) enforces parent class existence.',
  },
  {
    id: 'DD-10',
    title: 'Invalid Enum / Value Poisoning',
    path: 'users/userA/assessments/nli_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidAssessment validates kategori enum and 0 <= kkm <= 100.',
  },
  {
    id: 'DD-11',
    title: 'Oversized Payload / Denial of Wallet',
    path: 'users/userA/settings/main',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'logoDataUrl.size() <= 250000 and strict string bounds reject 1MB blobs.',
  },
  {
    id: 'DD-12',
    title: 'PII Scraping List Query on /users',
    path: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list: if false on /users/{userId} blocks collection-wide PII enumeration.',
  },
];
