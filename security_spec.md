# Nipa Cloud Memory & History — Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}` document and every subcollection document under `/users/{userId}/messages/{messageId}` and `/users/{userId}/memories/{memoryId}` belongs exclusively to the verified Firebase Auth user whose `request.auth.uid == userId`.
2. **Master Gate Parent Anchoring**: A `ConversationMessage` or `MemoryItem` cannot be created unless its parent `/users/{userId}` document already exists (`exists(...)`), preventing orphaned subcollection writes.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `id`, and `createdAt` can never be reassigned after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Verified Identity**: All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Bounded Payloads & Query Enforcement**: Every string and array is strictly size-bounded (`text <= 8000`, `content <= 500`, `imageThumb <= 60000`, `sources.size() <= 5`), and all `list` operations explicitly verify `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read/Write**: `get` or `create` `/users/uidA` with `request.auth == null`.
2. **Cross-Tenant Message Read**: Authenticated user `uidB` attempting `get` or `list` on `/users/uidA/messages`.
3. **Identity Spoofing on Create**: User `uidA` creating `/users/uidA/memories/mem1` with `ownerId: "uidB"`.
4. **Shadow Field Injection**: User `uidA` creating `/users/uidA` or `/users/uidA/memories/mem1` with an extra ghost field `isAdmin: true`.
5. **Unverified Email Access**: Authenticated user with `email_verified: false` writing to `/users/uidA/memories/mem1`.
6. **ID Poisoning**: Creating `/users/uidA/messages/<200-char-invalid-id$>` violating `isValidId()`.
7. **Server Timestamp Forgery**: Creating a message with backdated `createdAt` (`!= request.time`).
8. **Immutable Field Tampering**: Updating a memory `ownerId` or `createdAt` after creation.
9. **Oversized Image / Denial-of-Wallet Payload**: Creating a message with `imageThumb` exceeding `60000` characters or `text` exceeding `8000` characters.
10. **Unbounded Sources Array**: Creating a message with `sources` containing `6` items (`> 5`) or invalid element types.
11. **Orphaned Subcollection Write**: Creating `/users/uidA/messages/msg1` before `/users/uidA` exists.
12. **Blanket Query Scraping**: Querying `collection(db, "users/uidA/memories")` without filtering `where("ownerId", "==", uidA)` as `uidB`.
