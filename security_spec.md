# Security Specification — DIGDAYA 1.0 Firestore Rules

## 1. Data Invariants
1. All application data lives inside the dedicated workspace document `/workspaces/digdaya_primary` (`isValidWorkspaceId(workspaceId)`).
2. Every subcollection under `/workspaces/{workspaceId}/...` requires the parent `/workspaces/{workspaceId}` document to exist (`exists(...)` or same-batch `existsAfter(...)`).
3. Relational references (`students.classId`, `attendanceSessions.classId`, `assessments.classId`, `waliKelasLogs.classId`, `waliKelasLogs.studentId`, `guruWaliLogs.menteeId`) must reference existing (or same-batch created via `existsAfter`) documents within the same workspace.
4. Immutable workspace & temporal fields (`workspaceId`, `classId`, `createdAt`) cannot be modified after creation, and `createdAt`/`updatedAt` must strictly equal `request.time`.
5. No unbounded strings, no unbounded maps (`records.size() <= 300`, `scores.size() <= 300`), `logoDataUrl <= 250000`, and all document IDs must match `^[a-zA-Z0-9_-]+$` with length `<= 128`.
6. Collection-wide scans on `/workspaces` and `/workspaces/{workspaceId}/config` are blocked (`allow list: if false;`), and subcollection queries must filter `where('workspaceId', '==', workspaceId)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthorized Workspace ID**: Creating `/workspaces/other_tenant` violating `workspaceId == 'digdaya_primary'`.
2. **Invalid Config Document ID**: Writing `/workspaces/digdaya_primary/config/evil` outside `['settings', 'auth']`.
3. **Ghost / Shadow Field Injection**: Creating a `ClassRoom` with an extra field `isAdmin: true` or `shadowRole: "super"`.
4. **Unfiltered Subcollection List**: Listing `/workspaces/digdaya_primary/students` without `where('workspaceId', '==', 'digdaya_primary')`.
5. **WorkspaceId / ClassId Hijack on Update**: Updating `/workspaces/digdaya_primary/students/std_1` to change `workspaceId` or `classId`.
6. **Client Timestamp Forgery**: Creating a student with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Immortal `createdAt` Tampering**: Updating an existing class while modifying `createdAt`.
8. **ID Poisoning**: Creating `/workspaces/digdaya_primary/classes/bad$id..1500chars` violating `^[a-zA-Z0-9_-]+$` and length `<= 128`.
9. **Orphaned Student Creation**: Creating a student with `classId: "nonexistent_class"` where `existsAfter` fails.
10. **Invalid Enum / Value Poisoning**: Creating an `Assessment` with `kkm: 999` or `kategori: "Hack"` or `jenisKelamin: "X"`.
11. **Oversized Payload / Denial of Wallet**: Updating `/workspaces/digdaya_primary/config/settings` with `logoDataUrl` > 250,000 chars or `namaSekolah` > 200 chars.
12. **Root / Config Enumeration**: Listing `/workspaces` or `/workspaces/digdaya_primary/config` where `allow list: if false`.
