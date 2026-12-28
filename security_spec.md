# Security Specification — Public Receiver View / Owner-Only Customization

## 1. Data Invariants
1. **Receiver View Without Sign-In**: Anyone with the exact document ID (`keepsakes/primary`) may `get` that single greeting document (which contains zero email, phone, address, or other PII).
2. **No Collection Scraping**: `list` on `/keepsakes` is strictly denied (`if false`) so no caller can enumerate documents.
3. **Owner-Only Writes**: Only the verified Google account `laystunkill@gmail.com` (`email_verified == true`) may `create`, `update`, or `delete` documents in `/keepsakes/{keepsakeId}`.
4. **Ownership & Temporal Integrity**: `ownerId` must equal `request.auth.uid` on create and remain immutable. `createdAt` must equal `request.time` on create and remain immutable. `updatedAt` must equal `request.time` on every write.
5. **Strict Schema & Bounds**: Shadow/extra fields are blocked on both create and update; all string lengths, enum choices, integer bounds, and document IDs are strictly validated.

## 2. Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated `create /keepsakes/primary`
2. Unauthenticated `update /keepsakes/primary`
3. Unauthenticated `delete /keepsakes/primary`
4. Non-owner verified account (`intruder@gmail.com`) `update /keepsakes/primary`
5. Spoofed unverified owner (`laystunkill@gmail.com`, `email_verified: false`) `update /keepsakes/primary`
6. Collection enumeration `list /keepsakes` (even if authenticated as non-owner)
7. Shadow field on create (`"isAdmin": true`)
8. Oversized `letterBody` (`> 10000` chars)
9. Poisoned document ID (`../../evil` or >128 chars)
10. Invalid `selectedSongId` enum value
11. Client-forged `updatedAt` timestamp
12. Mutating immutable `ownerId` or `createdAt` on update

## 3. Cloud Audio & Slideshow Photo Invariants
- Subcollections `/keepsakes/{keepsakeId}/audioMeta/{metaId}`, `/audioChunks/{chunkId}`, `/photoMeta/{metaId}`, and `/photos/{photoId}` allow exact-ID `get` for receiver playback/display with zero PII, deny `list` (`if false`), and restrict all writes/deletes to verified owner `laystunkill@gmail.com`.
- `photoMeta.items` is bounded to `<= 20` slide descriptors with valid IDs, `kind in ['builtin', 'cloud']`, and bounded caption/date/title/location lengths.
- `photos` documents are immutable after creation, enforce `mimeType` matching `^image/(jpeg|jpg|png|webp)$`, and cap `dataUrl` at `750000` chars matching `^data:image/(jpeg|jpg|png|webp);base64,.*`.

## 4. Reusable Multi-Letter Index Invariants
- `/ownerIndexes/{ownerUid}/letters/{letterId}` is strictly private to the verified owner (`isVerifiedOwner() && ownerUid == request.auth.uid && existing().ownerId == request.auth.uid`) for `get`, `list`, `create`, `update`, and `delete`.
- Receivers opening `?letter=<keepsakeId>` can only `get` that exact greeting document and its associated media — they can never list or discover other people's greetings.


