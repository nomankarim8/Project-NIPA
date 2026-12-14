/**
 * Payload-First Security Test Specification for Nipa Firestore Rules.
 * Verifies that all 12 Dirty Dozen adversarial payloads violate the enforced invariants
 * mirrored verbatim between firebase-blueprint.json and firestore.rules.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: "get" | "list" | "create" | "update";
  expectedResult: "PERMISSION_DENIED";
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: "DD-01",
    description: "Unauthenticated profile write",
    collectionPath: "/users/userA",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { uid: "userA", displayName: "Intruder" },
  },
  {
    id: "DD-02",
    description: "Cross-tenant message read",
    collectionPath: "/users/userA/messages/msg1",
    operation: "get",
    expectedResult: "PERMISSION_DENIED",
  },
  {
    id: "DD-03",
    description: "Owner UID spoofing on memory create",
    collectionPath: "/users/userA/memories/mem1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { id: "mem1", ownerId: "userB", content: "Spoof", category: "fact" },
  },
  {
    id: "DD-04",
    description: "Shadow field injection (isAdmin)",
    collectionPath: "/users/userA",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { uid: "userA", displayName: "Noman", isAdmin: true },
  },
  {
    id: "DD-05",
    description: "Unverified email write attempt",
    collectionPath: "/users/userA/memories/mem1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
  },
  {
    id: "DD-06",
    description: "Document ID poisoning with illegal characters",
    collectionPath: "/users/userA/messages/bad$id/../../../",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
  },
  {
    id: "DD-07",
    description: "Backdated createdAt timestamp forgery",
    collectionPath: "/users/userA/messages/msg1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { createdAt: "2020-01-01T00:00:00Z" },
  },
  {
    id: "DD-08",
    description: "Tampering with immutable createdAt on memory update",
    collectionPath: "/users/userA/memories/mem1",
    operation: "update",
    expectedResult: "PERMISSION_DENIED",
    payload: { createdAt: "2021-01-01T00:00:00Z" },
  },
  {
    id: "DD-09",
    description: "Oversized imageThumb exceeding 60000 chars",
    collectionPath: "/users/userA/messages/msg1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { imageThumb: "x".repeat(60001) },
  },
  {
    id: "DD-10",
    description: "Unbounded sources array exceeding 5 items",
    collectionPath: "/users/userA/messages/msg1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { sources: [1, 2, 3, 4, 5, 6] },
  },
  {
    id: "DD-11",
    description: "Orphaned message write before parent user doc exists",
    collectionPath: "/users/userA/messages/msg1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
  },
  {
    id: "DD-12",
    description: "Cross-tenant collection list scraping",
    collectionPath: "/users/userA/memories",
    operation: "list",
    expectedResult: "PERMISSION_DENIED",
  },
  {
    id: "DD-13",
    description: "Out-of-bounds habit reminderHour injection",
    collectionPath: "/users/userA/habits/hab1",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { id: "hab1", ownerId: "userA", reminderHour: 99 },
  },
  {
    id: "DD-14",
    description: "Unauthorized journal entry mutation (update forbidden)",
    collectionPath: "/users/userA/journal/j1",
    operation: "update",
    expectedResult: "PERMISSION_DENIED",
    payload: { amount: 0 },
  },
];
