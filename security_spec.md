# Security Specification — DIGDAYA 1.0 Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every subcollection under `/users/{userId}/...` requires the parent `/users/{userId}` document to exist (`exists(/databases/$(database)/documents/users/$(userId))`).
3. Relational references (`students.classId`, `attendanceSessions.classId`, `assessments.classId`, `waliKelasLogs.classId`, `waliKelasLogs.studentId`, `guruWaliLogs.menteeId`) must reference existing (or same-batch created via `existsAfter`) documents within the same user's namespace.
4. Immutable ownership & temporal fields (`ownerId`, `uid`, `createdAt`) cannot be modified after creation, and `createdAt`/`updatedAt` must strictly equal `request.time`.
5. No unbounded strings, no unbounded maps (`records.size() <= 200`, `scores.size() <= 200`), and all document IDs must match `^[a-zA-Z0-9_-]+$` with length `<= 128`.
6. PII (`email` on `/users/{userId}`, `kontak` on students/mentees) is isolated to owner-only reads (`isOwner(userId)`), with zero blanket reads (`allow list` on `/users` is `false`).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on User Profile**: Creating `/users/victimUid` as `attackerUid` (`uid: "victimUid"`).
2. **Email Unverified Write**: Writing `/users/userA/classes/cls1` when `request.auth.token.email_verified == false`.
3. **Ghost / Shadow Field Injection**: Creating a `ClassRoomDoc` with an extra field `isAdmin: true` or `shadowRole: "super"`.
4. **Cross-Tenant Subcollection Read/List**: Listing `/users/victimUid/students` while authenticated as `attackerUid`.
5. **OwnerId Hijack on Update**: Updating `/users/userA/classes/cls1` to change `ownerId` from `"userA"` to `"userB"`.
6. **Client Timestamp Forgery**: Creating a student with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Immortal `createdAt` Tampering**: Updating an existing class while modifying `createdAt`.
8. **ID Poisoning**: Creating `/users/userA/classes/bad$id..1500chars` violating `^[a-zA-Z0-9_-]+$` and length `<= 128`.
9. **Orphaned Student Creation**: Creating a student with `classId: "nonexistent_class"` where `existsAfter` fails.
10. **Invalid Enum / Value Poisoning**: Creating an `AssessmentDoc` with `kkm: 999` or `kategori: "Hack"` or `jenisKelamin: "X"`.
11. **Oversized Payload / Denial of Wallet**: Creating `SchoolSettingsDoc` with `logoDataUrl` > 250,000 chars or `namaSekolah` > 200 chars.
12. **PII Scraping List Query**: Listing `/users` collection or reading `/users/otherUid` without matching `uid`.
