export type AppState = "idle" | "listening" | "processing" | "speaking";

export type MoodIntensity = "chill" | "balanced" | "dramatic";

export type VoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";

export type LanguageMode = "bengali" | "banglish" | "english";

export type MemoryCategory = "preference" | "routine" | "fact" | "task";

export interface GroundingSource {
  title: string;
  uri: string;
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

export interface ActionCard {
  id: string;
  type: "draft" | "weather" | "youtube" | "workspace";
  title: string;
  subtitle?: string;
  content?: string;
  channel?: "whatsapp" | "email" | "code";
  language?: string;
  recipient?: string;
  url?: string;
  meta?: Record<string, string>;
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
}

export const DEFAULT_SETTINGS: AppSettings = {
  silenceTimeoutMs: 1500,
  soundEffects: true,
  mood: "balanced",
  voiceName: "Kore",
  languageMode: "bengali",
};
