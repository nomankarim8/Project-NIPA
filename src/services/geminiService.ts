import type {
  ActionCard,
  AttachedDocument,
  AttachedImage,
  ChatMessage,
  GroundingSource,
  LanguageMode,
  MemoryCategory,
  MemoryItem,
  MoodIntensity,
  PendingWorkspaceAction,
  TimerCommand,
  VoiceName,
} from "../types";

export function resetNipaSession() {
  // Chat history is managed per-session on the client and synced to Firestore when signed in.
}

export interface StreamResponseOptions {
  prompt: string;
  history: ChatMessage[];
  mood: MoodIntensity;
  languageMode: LanguageMode;
  workspaceToken?: string | null;
  image?: AttachedImage | null;
  document?: AttachedDocument | null;
  memories?: MemoryItem[];
  activeTimers?: { label: string; kind: string; remainingSeconds: number; status: string }[];
  onChunk?: (deltaText: string, fullText: string) => void;
  onAction?: (action: { url: string; actionType: string; query: string }) => void;
  onCard?: (card: ActionCard) => void;
  onPendingWorkspaceAction?: (action: PendingWorkspaceAction) => void;
  onSources?: (sources: GroundingSource[]) => void;
  onMemorySaved?: (memory: { content: string; category: MemoryCategory }) => void;
  onMemoryDeleted?: (keyword: string) => void;
  onTimerCommand?: (command: TimerCommand) => void;
  signal?: AbortSignal;
}

export interface StreamResponseResult {
  text: string;
  actionUrl?: string;
  sources: GroundingSource[];
  cards: ActionCard[];
}

export async function streamNipaResponse({
  prompt,
  history,
  mood,
  languageMode,
  workspaceToken,
  image,
  document,
  memories,
  activeTimers,
  onChunk,
  onAction,
  onCard,
  onPendingWorkspaceAction,
  onSources,
  onMemorySaved,
  onMemoryDeleted,
  onTimerCommand,
  signal,
}: StreamResponseOptions): Promise<StreamResponseResult> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (workspaceToken) {
    headers.Authorization = `Bearer ${workspaceToken}`;
  }

  const response = await fetch("/api/chat/stream", {
    method: "POST",
    headers,
    body: JSON.stringify({
      prompt,
      mood,
      languageMode,
      image: image ? { data: image.data, mimeType: image.mimeType } : undefined,
      document: document
        ? {
            name: document.name,
            mimeType: document.mimeType,
            data: document.data,
            kind: document.kind,
          }
        : undefined,
      memories: memories?.slice(0, 25).map((m) => ({
        content: m.content,
        category: m.category,
      })),
      activeTimers,
      history: history.map((m) => ({ sender: m.sender, text: m.text })),
    }),
    signal,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error) errorMessage = errJson.error;
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(errorMessage);
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  let actionUrl: string | undefined;
  let sources: GroundingSource[] = [];
  const cards: ActionCard[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const event of events) {
      const lines = event.split("\n");
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payloadStr = line.slice(6).trim();
        if (!payloadStr) continue;

        let payload: {
          text?: string;
          action?: { url: string; actionType: string; query: string };
          card?: ActionCard;
          pendingWorkspaceAction?: PendingWorkspaceAction;
          sources?: GroundingSource[];
          memorySaved?: { content: string; category: MemoryCategory };
          memoryDeleted?: { keyword: string };
          timerCommand?: TimerCommand;
          done?: boolean;
          error?: string;
        };
        try {
          payload = JSON.parse(payloadStr);
        } catch {
          continue;
        }

        if (payload.error) {
          throw new Error(payload.error);
        }
        if (payload.action?.url) {
          actionUrl = payload.action.url;
          onAction?.(payload.action);
        }
        if (payload.card?.title) {
          cards.push(payload.card);
          onCard?.(payload.card);
        }
        if (payload.pendingWorkspaceAction?.title) {
          onPendingWorkspaceAction?.(payload.pendingWorkspaceAction);
        }
        if (Array.isArray(payload.sources)) {
          sources = payload.sources;
          onSources?.(sources);
        }
        if (payload.memorySaved?.content) {
          onMemorySaved?.(payload.memorySaved);
        }
        if (payload.memoryDeleted?.keyword) {
          onMemoryDeleted?.(payload.memoryDeleted.keyword);
        }
        if (payload.timerCommand?.operation) {
          onTimerCommand?.(payload.timerCommand);
        }
        if (payload.text) {
          fullText += payload.text;
          onChunk?.(payload.text, fullText);
        }
      }
    }
  }

  return {
    text: fullText || "Ugh, fine. I have nothing to say.",
    actionUrl,
    sources,
    cards,
  };
}

export async function streamNipaSpeech(options: {
  text: string;
  mood: MoodIntensity;
  voiceName: VoiceName;
  languageMode: LanguageMode;
  onPcmChunk: (base64Pcm: string) => void;
  signal?: AbortSignal;
}): Promise<{ played: boolean; quotaFallback: boolean }> {
  const { text, mood, voiceName, languageMode, onPcmChunk, signal } = options;
  const response = await fetch("/api/tts/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, mood, voiceName, languageMode }),
    signal,
  });

  if (!response.ok) {
    if (response.status === 429) {
      return { played: false, quotaFallback: true };
    }
    let errorMessage = `TTS failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error) errorMessage = errJson.error;
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(errorMessage);
  }

  if (!response.body) return { played: false, quotaFallback: false };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedAudio = false;
  let quotaFallback = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const event of events) {
      const lines = event.split("\n");
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payloadStr = line.slice(6).trim();
        if (!payloadStr) continue;

        let payload: {
          pcm?: string;
          quotaFallback?: boolean;
          done?: boolean;
          error?: string;
        };
        try {
          payload = JSON.parse(payloadStr);
        } catch {
          continue;
        }

        if (payload.quotaFallback) {
          quotaFallback = true;
          continue;
        }
        if (payload.error) {
          throw new Error(payload.error);
        }
        if (payload.pcm) {
          receivedAudio = true;
          onPcmChunk(payload.pcm);
        }
      }
    }
  }

  return { played: receivedAudio, quotaFallback };
}

export async function getNipaAudio(
  text: string,
  mood: MoodIntensity = "balanced",
  voiceName: VoiceName = "Kore",
  languageMode: LanguageMode = "bengali"
): Promise<{ audio: string | null; quotaFallback: boolean }> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, mood, voiceName, languageMode }),
  });

  if (!response.ok) {
    if (response.status === 429) {
      return { audio: null, quotaFallback: true };
    }
    let errorMessage = `TTS failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error) errorMessage = errJson.error;
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return {
    audio: data?.audio || null,
    quotaFallback: Boolean(data?.quotaFallback),
  };
}

export async function transcribeAudio(
  audioBase64: string,
  mimeType = "audio/wav"
): Promise<string> {
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio: audioBase64, mimeType }),
  });

  if (!response.ok) {
    let errorMessage = `Transcription failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error) errorMessage = errJson.error;
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return typeof data?.transcript === "string" ? data.transcript.trim() : "";
}
