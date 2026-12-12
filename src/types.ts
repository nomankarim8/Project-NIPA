export type AppState = "idle" | "listening" | "processing" | "speaking";

export type MoodIntensity = "chill" | "balanced" | "dramatic";

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "nipa";
  text: string;
  timestamp?: number;
  sources?: GroundingSource[];
  actionUrl?: string;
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
