# Nipa Cloud Memory, Habits, Journal & History — Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}` document and every subcollection document under `messages`, `memories`, `habits`, and `journal` belongs exclusively to the verified Firebase Auth user whose `request.auth.uid == userId`.
2. **Master Gate Parent Anchoring**: Any `ConversationMessage`, `MemoryItem`, `HabitItem`, or `JournalEntry` cannot be created unless its parent `/users/{userId}` document already exists (`exists(...)`), preventing orphaned subcollection writes.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `id`, and `createdAt` can never be reassigned after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Verified Identity**: All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Bounded Payloads & Query Enforcement**: Every string and array is strictly size-bounded (`text <= 8000`, `content <= 500`, `imageThumb <= 60000`, `sources.size() <= 5`, `cards.size() <= 4`, `mapData.places.size() <= 6`, `habit.title <= 100`, `journal.note <= 500`), and all `list` operations explicitly verify `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read/Write**: `get` or `create` `/users/uidA` with `request.auth == null`.
2. **Cross-Tenant Message/Habit/Journal Read**: Authenticated user `uidB` attempting `get` or `list` on `/users/uidA/messages` or `/users/uidA/journal`.
3. **Identity Spoofing on Create**: User `uidA` creating `/users/uidA/memories/mem1` or `/users/uidA/habits/hab1` with `ownerId: "uidB"`.
4. **Shadow Field Injection**: User `uidA` creating `/users/uidA` or `/users/uidA/journal/j1` with an extra ghost field `isAdmin: true`.
5. **Unverified Email Access**: Authenticated user with `email_verified: false` writing to `/users/uidA/memories/mem1`.
6. **ID Poisoning**: Creating `/users/uidA/messages/<200-char-invalid-id$>` violating `isValidId()`.
7. **Server Timestamp Forgery**: Creating a message or journal entry with backdated `createdAt` (`!= request.time`).
8. **Immutable Field Tampering**: Updating a memory/habit `ownerId` or `createdAt` after creation.
9. **Oversized Image / Denial-of-Wallet Payload**: Creating a message with `imageThumb` exceeding `60000` characters or `text` exceeding `8000` characters.
10. **Unbounded Arrays**: Creating a message with `sources` containing `6` items (`> 5`) or `mapData.places` exceeding `6` places.
11. **Orphaned Subcollection Write**: Creating `/users/uidA/habits/hab1` before `/users/uidA` exists.
12. **Blanket Query Scraping**: Querying `collection(db, "users/uidA/journal")` without filtering `where("ownerId", "==", uidA)` as `uidB`.
