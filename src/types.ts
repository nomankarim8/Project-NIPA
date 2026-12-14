export type AppState = "idle" | "listening" | "processing" | "speaking";

export type MoodIntensity = "chill" | "balanced" | "dramatic";

export type VoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";

export type LanguageMode = "bengali" | "banglish" | "english";

export type ContextMode = "standard" | "developer" | "tutor" | "travel";

export type MemoryCategory = "preference" | "routine" | "fact" | "task";

export type HabitKind = "morning" | "hydration" | "evening" | "custom";

export type ExpenseCategory =
  | "food"
  | "transport"
  | "shopping"
  | "bills"
  | "health"
  | "other";

export type MoodTag =
  | "happy"
  | "calm"
  | "focused"
  | "tired"
  | "stressed"
  | "excited";

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface UserLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface AttachedImage {
  data: string;
  mimeType: string;
  thumbUrl: string;
}

export interface AttachedDocument {
  name: string;
  mimeType: string;
  data: string;
  kind: "pdf" | "text";
  sizeBytes?: number;
}

export interface MapPlaceItem {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
  openNow?: boolean;
  mapsUri?: string;
  directionsUri?: string;
}

export interface MapCardData {
  centerLat: number;
  centerLng: number;
  userLat?: number;
  userLng?: number;
  durationText?: string;
  distanceText?: string;
  travelMode?: string;
  places: MapPlaceItem[];
}

export interface ActionCard {
  id: string;
  type: "draft" | "weather" | "youtube" | "workspace" | "maps";
  title: string;
  subtitle?: string;
  content?: string;
  channel?: "whatsapp" | "email" | "code";
  language?: string;
  recipient?: string;
  url?: string;
  mapData?: MapCardData;
}

export interface PendingWorkspaceAction {
  id: string;
  operation: "create_event" | "create_task";
  title: string;
  description?: string;
  startIso?: string;
  endIso?: string;
  dueIso?: string;
  location?: string;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "nipa";
  text: string;
  timestamp?: number;
  sources?: GroundingSource[];
  actionUrl?: string;
  imageThumb?: string;
  attachmentName?: string;
  cards?: ActionCard[];
  isPinned?: boolean;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: MemoryCategory;
  createdAt: number;
  updatedAt: number;
}

export interface HabitItem {
  id: string;
  title: string;
  kind: HabitKind;
  streak: number;
  bestStreak: number;
  totalCompletions: number;
  lastCompletedDate?: string;
  enabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  createdAt: number;
  updatedAt: number;
}

export interface HabitCommand {
  operation: "checkin" | "create" | "toggle" | "list";
  title?: string;
  kind?: HabitKind;
  reminderHour?: number;
  reminderMinute?: number;
  enabled?: boolean;
}

export interface JournalEntry {
  id: string;
  kind: "expense" | "mood";
  title: string;
  amount?: number;
  currency?: string;
  expenseCategory?: ExpenseCategory;
  moodTag?: MoodTag;
  moodScore?: number;
  note?: string;
  createdAt: number;
}

export interface HudTimer {
  id: string;
  label: string;
  kind: "timer" | "reminder";
  totalMs: number;
  remainingMs: number;
  targetEndMs: number | null;
  status: "running" | "paused" | "ringing";
  createdAt: number;
}

export interface TimerCommand {
  operation: "set" | "pause" | "resume" | "cancel" | "list";
  kind: "timer" | "reminder";
  durationSeconds?: number;
  label?: string;
  query?: string;
}

export interface AppSettings {
  silenceTimeoutMs: 900 | 1500 | 2500;
  soundEffects: boolean;
  mood: MoodIntensity;
  voiceName: VoiceName;
  languageMode: LanguageMode;
  contextMode: ContextMode;
}

export const DEFAULT_SETTINGS: AppSettings = {
  silenceTimeoutMs: 1500,
  soundEffects: true,
  mood: "balanced",
  voiceName: "Kore",
  languageMode: "bengali",
  contextMode: "standard",
};

export interface SnapDetectionResult {
  qrUrl?: string;
  qrText?: string;
  suggestedTag?: "qr" | "receipt" | "math" | "error" | "code";
}
