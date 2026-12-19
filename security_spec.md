# Security Specification — PORAN STORY AI Firestore

## Data Invariants
1. **Strict Owner Isolation**: Every document lives under `/users/{userId}/...` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. **No Cross-User Reads or Lists**: `allow get` and `allow list` require `isOwner(userId)` (and `resource.data.ownerId == request.auth.uid` on lists).
3. **Referential Integrity**: Characters, Seasons, Episodes, Pages, and Translations must reference an existing parent Project owned by the same user (`exists()` / `existsAfter()`).
4. **Immutable Ownership & Creation Time**: `ownerId`, `id`, `projectId`, `createdAt` cannot be modified on update.
5. **Server Timestamps**: `createdAt` and `updatedAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on update.
6. **Strict Schema & Bounds**: Every write validates required/allowed keys (`hasAll` + `hasOnly`), types, regex IDs (`^[a-zA-Z0-9_\\-]+$`), and string size caps.
7. **Media Exclusion**: Base64 images and audio clips stay strictly local in IndexedDB to respect Firestore's 1 MB document limit.

## Dirty Dozen Adversarial Payloads (all must be DENIED)
1. Unauthenticated read to `/users/uidA/projects/proj_1`
2. Unverified email (`email_verified: false`) creating `/users/uidA/projects/proj_1`
3. Cross-user read: `uidB` reading `/users/uidA/projects/proj_1`
4. Cross-user write: `uidB` writing `/users/uidA/projects/proj_1` with `ownerId: uidB`
5. Identity spoofing: `uidA` creating `/users/uidA/projects/proj_1` with `ownerId: uidB`
6. Shadow field injection: `uidA` adding `isAdmin: true` to `/users/uidA/profile/info`
7. Oversized ID poisoning: 200-char doc ID `/users/uidA/projects/<200 chars>`
8. Value poisoning: `title` as a boolean or >200 char string
9. Client-forged timestamp: `createdAt` set to past date instead of `request.time`
10. Immutable field tampering: updating `ownerId` or `projectId` or `createdAt`
11. Orphan record: creating a page referencing a non-existent `projectId`
12. Unscoped list query: `uidB` listing `/users/uidA/pages`
