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
    title: 'Unauthorized Workspace ID',
    path: 'workspaces/other_tenant',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: "isValidWorkspaceId enforces workspaceId == 'digdaya_primary'.",
  },
  {
    id: 'DD-02',
    title: 'Invalid Config Document ID',
    path: 'workspaces/digdaya_primary/config/evil',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: "Only 'settings' and 'auth' documents are permitted under config/.",
  },
  {
    id: 'DD-03',
    title: 'Ghost / Shadow Field Injection',
    path: 'workspaces/digdaya_primary/classes/cls_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'data.keys().hasOnly(...) rejects unexpected fields like isAdmin or role.',
  },
  {
    id: 'DD-04',
    title: 'Unfiltered Subcollection List',
    path: 'workspaces/digdaya_primary/students',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: "allow list requires resource.data.workspaceId == workspaceId query filter.",
  },
  {
    id: 'DD-05',
    title: 'WorkspaceId / ClassId Hijack on Update',
    path: 'workspaces/digdaya_primary/students/std_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().workspaceId == existing().workspaceId and incoming().classId == existing().classId block re-parenting.',
  },
  {
    id: 'DD-06',
    title: 'Client Timestamp Forgery',
    path: 'workspaces/digdaya_primary/students/std_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time rejects forged client timestamps.',
  },
  {
    id: 'DD-07',
    title: 'Immortal createdAt Tampering',
    path: 'workspaces/digdaya_primary/classes/cls_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == existing().createdAt prevents modifying creation time.',
  },
  {
    id: 'DD-08',
    title: 'ID Poisoning (Invalid Chars / Oversized ID)',
    path: 'workspaces/digdaya_primary/classes/invalid$id..long',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(classId) enforces ^[a-zA-Z0-9_-]+$ and length <= 128.',
  },
  {
    id: 'DD-09',
    title: 'Orphaned Student Creation',
    path: 'workspaces/digdaya_primary/students/std_orphan',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'hasClassAfter(workspaceId, incoming().classId) enforces parent class existence.',
  },
  {
    id: 'DD-10',
    title: 'Invalid Enum / Value Poisoning',
    path: 'workspaces/digdaya_primary/assessments/nli_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidAssessment validates kategori enum and 0 <= kkm <= 100.',
  },
  {
    id: 'DD-11',
    title: 'Oversized Payload / Denial of Wallet',
    path: 'workspaces/digdaya_primary/config/settings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'logoDataUrl.size() <= 250000 and strict string bounds reject oversized blobs.',
  },
  {
    id: 'DD-12',
    title: 'Root / Config Enumeration',
    path: 'workspaces',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list: if false on /workspaces and /config blocks workspace enumeration.',
  },
];
