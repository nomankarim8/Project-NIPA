export type AppState = "idle" | "listening" | "processing" | "speaking";

export type MoodIntensity = "chill" | "balanced" | "dramatic";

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

export interface ChatMessage {
  id: string;
  sender: "user" | "nipa";
  text: string;
  timestamp?: number;
  sources?: GroundingSource[];
  actionUrl?: string;
  imageThumb?: string;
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
}

export const DEFAULT_SETTINGS: AppSettings = {
  silenceTimeoutMs: 1500,
  soundEffects: true,
  mood: "balanced",
};
