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
import type {
  ChatMessage,
  ExpenseCategory,
  HabitItem,
  HabitKind,
  JournalEntry,
  MapCardData,
  MemoryCategory,
  MemoryItem,
  MoodTag,
} from "../types";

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

function sanitizeMapDataForFirestore(raw: MapCardData): Record<string, unknown> | null {
  if (!Number.isFinite(raw.centerLat) || !Number.isFinite(raw.centerLng)) {
    return null;
  }
  const places = (Array.isArray(raw.places) ? raw.places : [])
    .slice(0, 6)
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map((p, idx) => {
      const obj: Record<string, unknown> = {
        id: String(p.id || `place_${idx}`).slice(0, 200),
        name: String(p.name || "Place").slice(0, 200),
        lat: Number(p.lat),
        lng: Number(p.lng),
      };
      if (typeof p.address === "string" && p.address.trim()) {
        obj.address = p.address.trim().slice(0, 300);
      }
      if (typeof p.rating === "number" && p.rating >= 0 && p.rating <= 5) {
        obj.rating = Number(p.rating);
      }
      if (typeof p.userRatingCount === "number" && p.userRatingCount >= 0) {
        obj.userRatingCount = Math.round(p.userRatingCount);
      }
      if (typeof p.openNow === "boolean") {
        obj.openNow = p.openNow;
      }
      if (typeof p.mapsUri === "string" && /^https:\/\//i.test(p.mapsUri)) {
        obj.mapsUri = p.mapsUri.slice(0, 1000);
      }
      if (typeof p.directionsUri === "string" && /^https:\/\//i.test(p.directionsUri)) {
        obj.directionsUri = p.directionsUri.slice(0, 1000);
      }
      return obj;
    });

  const md: Record<string, unknown> = {
    centerLat: Number(raw.centerLat),
    centerLng: Number(raw.centerLng),
    places,
  };
  if (typeof raw.userLat === "number" && Number.isFinite(raw.userLat)) {
    md.userLat = raw.userLat;
  }
  if (typeof raw.userLng === "number" && Number.isFinite(raw.userLng)) {
    md.userLng = raw.userLng;
  }
  if (typeof raw.durationText === "string" && raw.durationText.trim()) {
    md.durationText = raw.durationText.trim().slice(0, 80);
  }
  if (typeof raw.distanceText === "string" && raw.distanceText.trim()) {
    md.distanceText = raw.distanceText.trim().slice(0, 80);
  }
  if (typeof raw.travelMode === "string" && raw.travelMode.trim()) {
    md.travelMode = raw.travelMode.trim().slice(0, 30);
  }
  return md;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const displayName =
    (user.displayName || user.email?.split("@")[0] || "User")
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
          attachmentName:
            typeof d.attachmentName === "string" ? d.attachmentName : undefined,
          cards: Array.isArray(d.cards) ? d.cards : undefined,
          isPinned: typeof d.isPinned === "boolean" ? d.isPinned : false,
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

  if (message.attachmentName && message.attachmentName.trim()) {
    payload.attachmentName = message.attachmentName.trim().slice(0, 200);
  }

  if (Array.isArray(message.cards) && message.cards.length > 0) {
    payload.cards = message.cards.slice(0, 4).map((c) => {
      const cardObj: Record<string, unknown> = {
        id: String(c.id || `card_${Date.now()}`).slice(0, 128),
        type:
          c.type === "weather" ||
          c.type === "youtube" ||
          c.type === "workspace" ||
          c.type === "maps"
            ? c.type
            : "draft",
        title: String(c.title || "Card").slice(0, 200),
      };
      if (typeof c.subtitle === "string" && c.subtitle) {
        cardObj.subtitle = c.subtitle.slice(0, 300);
      }
      if (typeof c.content === "string" && c.content) {
        cardObj.content = c.content.slice(0, 4000);
      }
      if (c.channel === "whatsapp" || c.channel === "email" || c.channel === "code") {
        cardObj.channel = c.channel;
      }
      if (typeof c.language === "string" && c.language) {
        cardObj.language = c.language.slice(0, 40);
      }
      if (typeof c.recipient === "string" && c.recipient) {
        cardObj.recipient = c.recipient.slice(0, 200);
      }
      if (typeof c.url === "string" && /^https:\/\//i.test(c.url)) {
        cardObj.url = c.url.slice(0, 1000);
      }
      if (c.mapData) {
        const sanitizedMd = sanitizeMapDataForFirestore(c.mapData);
        if (sanitizedMd) {
          cardObj.mapData = sanitizedMd;
        }
      }
      return cardObj;
    });
  }

  if (typeof message.isPinned === "boolean") {
    payload.isPinned = message.isPinned;
  }

  try {
    await setDoc(doc(db, "users", uid, "messages", safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleUserMessagePin(
  uid: string,
  messageId: string,
  isPinned: boolean
): Promise<void> {
  const safeId = sanitizeDocId(messageId, "msg");
  const path = `users/${uid}/messages/${safeId}`;
  try {
    await updateDoc(doc(db, "users", uid, "messages", safeId), { isPinned });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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

export function subscribeUserHabits(
  uid: string,
  onHabits: (habits: HabitItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/habits`;
  const q = query(
    collection(db, "users", uid, "habits"),
    where("ownerId", "==", uid),
    limit(30)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: HabitItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const kind: HabitKind =
          d.kind === "morning" || d.kind === "hydration" || d.kind === "evening"
            ? d.kind
            : "custom";
        items.push({
          id: docSnap.id,
          title: typeof d.title === "string" ? d.title : "Habit",
          kind,
          streak: typeof d.streak === "number" ? d.streak : 0,
          bestStreak: typeof d.bestStreak === "number" ? d.bestStreak : 0,
          totalCompletions:
            typeof d.totalCompletions === "number" ? d.totalCompletions : 0,
          lastCompletedDate:
            typeof d.lastCompletedDate === "string" ? d.lastCompletedDate : undefined,
          enabled: Boolean(d.enabled),
          reminderHour: typeof d.reminderHour === "number" ? d.reminderHour : 9,
          reminderMinute: typeof d.reminderMinute === "number" ? d.reminderMinute : 0,
          createdAt: toMillis(d.createdAt),
          updatedAt: toMillis(d.updatedAt),
        });
      });
      items.sort((a, b) => a.reminderHour * 60 + a.reminderMinute - (b.reminderHour * 60 + b.reminderMinute));
      onHabits(items);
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

export async function saveUserHabit(uid: string, habit: HabitItem): Promise<void> {
  const safeId = sanitizeDocId(habit.id, "hab");
  const path = `users/${uid}/habits/${safeId}`;
  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    title: habit.title.trim().slice(0, 100) || "Habit",
    kind: habit.kind,
    streak: Math.max(0, Math.round(habit.streak)),
    bestStreak: Math.max(0, Math.round(habit.bestStreak)),
    totalCompletions: Math.max(0, Math.round(habit.totalCompletions)),
    enabled: Boolean(habit.enabled),
    reminderHour: Math.max(0, Math.min(23, Math.round(habit.reminderHour))),
    reminderMinute: Math.max(0, Math.min(59, Math.round(habit.reminderMinute))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (habit.lastCompletedDate) {
    payload.lastCompletedDate = habit.lastCompletedDate.slice(0, 20);
  }
  try {
    await setDoc(doc(db, "users", uid, "habits", safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserHabit(
  uid: string,
  habitId: string,
  patch: Partial<
    Pick<
      HabitItem,
      | "title"
      | "streak"
      | "bestStreak"
      | "totalCompletions"
      | "lastCompletedDate"
      | "enabled"
      | "reminderHour"
      | "reminderMinute"
    >
  >
): Promise<void> {
  const safeId = sanitizeDocId(habitId, "hab");
  const path = `users/${uid}/habits/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.title === "string") payload.title = patch.title.trim().slice(0, 100);
  if (typeof patch.streak === "number") payload.streak = Math.max(0, Math.round(patch.streak));
  if (typeof patch.bestStreak === "number")
    payload.bestStreak = Math.max(0, Math.round(patch.bestStreak));
  if (typeof patch.totalCompletions === "number")
    payload.totalCompletions = Math.max(0, Math.round(patch.totalCompletions));
  if (typeof patch.lastCompletedDate === "string")
    payload.lastCompletedDate = patch.lastCompletedDate.slice(0, 20);
  if (typeof patch.enabled === "boolean") payload.enabled = patch.enabled;
  if (typeof patch.reminderHour === "number")
    payload.reminderHour = Math.max(0, Math.min(23, Math.round(patch.reminderHour)));
  if (typeof patch.reminderMinute === "number")
    payload.reminderMinute = Math.max(0, Math.min(59, Math.round(patch.reminderMinute)));

  try {
    await updateDoc(doc(db, "users", uid, "habits", safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserHabitDoc(
  uid: string,
  habitId: string
): Promise<void> {
  const safeId = sanitizeDocId(habitId, "hab");
  const path = `users/${uid}/habits/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "habits", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserJournal(
  uid: string,
  onEntries: (entries: JournalEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/journal`;
  const q = query(
    collection(db, "users", uid, "journal"),
    where("ownerId", "==", uid),
    limit(150)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: JournalEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const expenseCat: ExpenseCategory | undefined =
          d.expenseCategory === "food" ||
          d.expenseCategory === "transport" ||
          d.expenseCategory === "shopping" ||
          d.expenseCategory === "bills" ||
          d.expenseCategory === "health" ||
          d.expenseCategory === "other"
            ? d.expenseCategory
            : undefined;
        const moodTag: MoodTag | undefined =
          d.moodTag === "happy" ||
          d.moodTag === "calm" ||
          d.moodTag === "focused" ||
          d.moodTag === "tired" ||
          d.moodTag === "stressed" ||
          d.moodTag === "excited"
            ? d.moodTag
            : undefined;

        items.push({
          id: docSnap.id,
          kind: d.kind === "mood" ? "mood" : "expense",
          title: typeof d.title === "string" ? d.title : "Log",
          amount: typeof d.amount === "number" ? d.amount : undefined,
          currency: typeof d.currency === "string" ? d.currency : undefined,
          expenseCategory: expenseCat,
          moodTag,
          moodScore: typeof d.moodScore === "number" ? d.moodScore : undefined,
          note: typeof d.note === "string" ? d.note : undefined,
          createdAt: toMillis(d.createdAt),
        });
      });
      items.sort((a, b) => b.createdAt - a.createdAt);
      onEntries(items);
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

export async function saveUserJournalEntry(
  uid: string,
  entry: Omit<JournalEntry, "id" | "createdAt"> & { id?: string }
): Promise<JournalEntry> {
  const safeId = sanitizeDocId(
    entry.id || `jnl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    "jnl"
  );
  const path = `users/${uid}/journal/${safeId}`;
  const cleanTitle = (entry.title || "Entry").trim().slice(0, 160) || "Entry";

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    kind: entry.kind === "mood" ? "mood" : "expense",
    title: cleanTitle,
    createdAt: serverTimestamp(),
  };
  if (typeof entry.amount === "number" && Number.isFinite(entry.amount) && entry.amount >= 0) {
    payload.amount = Math.min(100_000_000, Number(entry.amount));
  }
  if (typeof entry.currency === "string" && entry.currency.trim()) {
    payload.currency = entry.currency.trim().toUpperCase().slice(0, 10);
  }
  if (entry.expenseCategory) {
    payload.expenseCategory = entry.expenseCategory;
  }
  if (entry.moodTag) {
    payload.moodTag = entry.moodTag;
  }
  if (typeof entry.moodScore === "number" && Number.isFinite(entry.moodScore)) {
    payload.moodScore = Math.max(1, Math.min(5, Math.round(entry.moodScore)));
  }
  if (typeof entry.note === "string" && entry.note.trim()) {
    payload.note = entry.note.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, "users", uid, "journal", safeId), payload);
    return {
      ...entry,
      id: safeId,
      title: cleanTitle,
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserJournalEntryDoc(
  uid: string,
  entryId: string
): Promise<void> {
  const safeId = sanitizeDocId(entryId, "jnl");
  const path = `users/${uid}/journal/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "journal", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
