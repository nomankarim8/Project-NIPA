import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type { ChatMessage, MemoryCategory, MemoryItem } from "../types";

const MAX_TEXT_LENGTH = 8000;
const MAX_ACTION_URL_LENGTH = 1000;
const MAX_THUMB_LENGTH = 60000;
const MAX_MEMORY_CONTENT_LENGTH = 500;
const MAX_DISPLAY_NAME_LENGTH = 80;

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return fallback;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const displayName = (user.displayName || user.email?.split("@")[0] || "User")
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LENGTH) || "User";

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data()?.displayName !== displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserMessages(
  uid: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/messages`;
  const q = query(
    collection(db, "users", uid, "messages"),
    where("ownerId", "==", uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: docSnap.id,
          sender: d.sender === "user" ? "user" : "nipa",
          text: typeof d.text === "string" ? d.text : "",
          timestamp: toMillis(d.createdAt),
          actionUrl: typeof d.actionUrl === "string" ? d.actionUrl : undefined,
          imageThumb: typeof d.imageThumb === "string" ? d.imageThumb : undefined,
          sources: Array.isArray(d.sources) ? d.sources : undefined,
        });
      });
      items.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
      onMessages(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function saveUserMessage(
  uid: string,
  message: ChatMessage
): Promise<void> {
  const safeId = sanitizeDocId(message.id, "msg");
  const path = `users/${uid}/messages/${safeId}`;
  const cleanText = (message.text || "...").trim().slice(0, MAX_TEXT_LENGTH);

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    sender: message.sender,
    text: cleanText,
    createdAt: serverTimestamp(),
  };

  if (message.actionUrl && /^https:\/\//i.test(message.actionUrl)) {
    payload.actionUrl = message.actionUrl.slice(0, MAX_ACTION_URL_LENGTH);
  }

  if (
    message.imageThumb &&
    message.imageThumb.startsWith("data:image/") &&
    message.imageThumb.length <= MAX_THUMB_LENGTH
  ) {
    payload.imageThumb = message.imageThumb;
  }

  if (Array.isArray(message.sources) && message.sources.length > 0) {
    payload.sources = message.sources
      .slice(0, 5)
      .filter((s) => s && typeof s.title === "string" && typeof s.uri === "string")
      .map((s) => ({
        title: s.title.slice(0, 200),
        uri: s.uri.slice(0, 1000),
      }));
  }

  try {
    await setDoc(doc(db, "users", uid, "messages", safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearUserMessages(
  uid: string,
  messageIds: string[]
): Promise<void> {
  if (messageIds.length === 0) return;
  const path = `users/${uid}/messages`;
  try {
    const batch = writeBatch(db);
    for (const id of messageIds.slice(0, 450)) {
      const safeId = sanitizeDocId(id, "msg");
      batch.delete(doc(db, "users", uid, "messages", safeId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserMemories(
  uid: string,
  onMemories: (memories: MemoryItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/memories`;
  const q = query(
    collection(db, "users", uid, "memories"),
    where("ownerId", "==", uid),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: MemoryItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const cat: MemoryCategory =
          d.category === "preference" ||
          d.category === "routine" ||
          d.category === "task"
            ? d.category
            : "fact";
        items.push({
          id: docSnap.id,
          content: typeof d.content === "string" ? d.content : "",
          category: cat,
          createdAt: toMillis(d.createdAt),
          updatedAt: toMillis(d.updatedAt),
        });
      });
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      onMemories(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function saveUserMemory(
  uid: string,
  content: string,
  category: MemoryCategory = "fact"
): Promise<MemoryItem | null> {
  const clean = content.trim().slice(0, MAX_MEMORY_CONTENT_LENGTH);
  if (clean.length < 2) return null;

  const id = `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/memories/${id}`;

  try {
    await setDoc(doc(db, "users", uid, "memories", id), {
      id,
      ownerId: uid,
      content: clean,
      category,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return { id, content: clean, category, createdAt: now, updatedAt: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserMemoryDoc(
  uid: string,
  memoryId: string
): Promise<void> {
  const safeId = sanitizeDocId(memoryId, "mem");
  const path = `users/${uid}/memories/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "memories", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
