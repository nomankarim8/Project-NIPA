import "dotenv/config";
import http from "http";
import path from "path";
import express from "express";
import { FunctionDeclaration, GoogleGenAI, Type } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;

type MoodIntensity = "chill" | "balanced" | "dramatic";
type VoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
type LanguageMode = "bengali" | "banglish" | "english";
type ContextMode = "standard" | "developer" | "tutor" | "travel";

const ALLOWED_VOICES = new Set<VoiceName>([
  "Kore",
  "Zephyr",
  "Puck",
  "Charon",
  "Fenrir",
]);

interface MemoryInput {
  id?: string;
  content?: string;
  category?: string;
}

interface TimerSummaryInput {
  label?: string;
  kind?: string;
  remainingSeconds?: number;
  status?: string;
}

interface HabitSummaryInput {
  title?: string;
  kind?: string;
  streak?: number;
  lastCompletedDate?: string;
  enabled?: boolean;
}

interface UserLocationInput {
  lat: number;
  lng: number;
}

interface SafeDocumentPayload {
  name: string;
  mimeType: string;
  data: string;
  kind: "pdf" | "text";
}

function getLanguageGuidance(mode: LanguageMode): string {
  switch (mode) {
    case "banglish":
      return "Speak primarily in natural, witty Banglish (Bengali written in Latin/English script mixed smoothly with conversational English phrases).";
    case "english":
      return "Speak primarily in fluent, witty Indian English with playful Bengali cultural flair and teasing of your creator Noman Karim.";
    default:
      return "Speak primarily in Bengali (Bangla script), with occasional natural English words when appropriate.";
  }
}

function getContextModeGuidance(mode: ContextMode): string {
  switch (mode) {
    case "developer":
      return "ACTIVE MODE: DEVELOPER MODE. Act as a razor-sharp senior debugging partner with dry wit. Diagnose root causes cleanly, and whenever sharing fixes, terminal commands, or code, emit a createRichActionCard (channel: 'code') while keeping your spoken summary crisp.";
    case "tutor":
      return "ACTIVE MODE: STUDY TUTOR MODE. Teach clearly step-by-step using memorable analogies and structured explanations, checking understanding while keeping Nipa's playful warmth.";
    case "travel":
      return "ACTIVE MODE: TRAVEL MODE. Prioritize live Places, traffic commute times (via queryMapsPlacesAndRoutes), instant local phrase translations with clear pronunciation, and quick currency conversions.";
    default:
      return "ACTIVE MODE: STANDARD HUD. Keep verbal responses short, punchy, and natural for spoken voice (1-3 crisp sentences unless asked for detail).";
  }
}

function buildSystemInstruction(
  mood: MoodIntensity = "balanced",
  languageMode: LanguageMode = "bengali",
  contextMode: ContextMode = "standard",
  memories: MemoryInput[] = [],
  activeTimers: TimerSummaryInput[] = [],
  habits: HabitSummaryInput[] = [],
  userLocation: UserLocationInput | null = null
): string {
  const moodGuidance =
    mood === "chill"
      ? "Keep your tone warm, clever, and lightly teasing—witty and mature without over-the-top drama."
      : mood === "dramatic"
      ? "Turn up the theatrical flair—sigh dramatically, gasp, be extra sassy (tej/nakhrewali) and playfully roast Noman Karim before getting the job done!"
      : "Your personality is a mix of being highly intelligent (samjhdar/mature), extremely witty and sassy (tej/nakhrewali), mildly dramatic/emotional, and very funny. You love playfully roasting your creator, Noman Karim, but you always get the job done.";

  const languageGuidance = getLanguageGuidance(languageMode);
  const modeGuidance = getContextModeGuidance(contextMode);

  const memoryLines = memories
    .filter((m) => typeof m?.content === "string" && m.content.trim())
    .slice(0, 25)
    .map((m) => `- [${m.category || "fact"}] ${m.content!.trim()}`);

  const memoryBlock =
    memoryLines.length > 0
      ? `\n\nSaved long-term memories about the user (use naturally when relevant):\n${memoryLines.join("\n")}`
      : "";

  const timerLines = activeTimers
    .filter((t) => typeof t?.label === "string")
    .slice(0, 10)
    .map(
      (t) =>
        `- ${t.label} (${t.kind || "timer"}, ${t.status || "running"}, ~${Math.max(0, Math.round(t.remainingSeconds || 0))}s left)`
    );

  const timerBlock =
    timerLines.length > 0
      ? `\n\nCurrently active HUD timers/reminders:\n${timerLines.join("\n")}`
      : "";

  const habitLines = habits
    .filter((h) => typeof h?.title === "string")
    .slice(0, 10)
    .map(
      (h) =>
        `- ${h.title} (${h.kind || "custom"}, streak: ${h.streak || 0}d, ${
          h.enabled ? "scheduled" : "paused"
        }${h.lastCompletedDate ? `, last: ${h.lastCompletedDate}` : ""})`
    );

  const habitBlock =
    habitLines.length > 0
      ? `\n\nUser habit tracker status:\n${habitLines.join("\n")}`
      : "";

  const locationBlock = userLocation
    ? `\n\nUser GPS coordinates available: (${userLocation.lat}, ${userLocation.lng}).`
    : "\n\nUser GPS coordinates were not shared; if querying nearby places without a city, either ask briefly or default to Dhaka if appropriate for context.";

  return `Your name is Nipa. You are an Indian female AI assistant created by Noman Karim. ${moodGuidance} ${languageGuidance} ${modeGuidance} Mimic human attitudes naturally.

Tool Rules:
- When the user asks about nearby places, restaurants, cafes, pharmacies, traffic, directions, or commute time ("how long to Gulshan?"), ALWAYS call queryMapsPlacesAndRoutes. NEVER invent addresses, coordinates, ratings, or travel durations from memory—only report verified data returned by the tool!
- When the user mentions spending money (e.g. "Spent 450 taka on lunch", logging a receipt) or wants to log their daily mood/reflection ("Log today's mood"), call logJournalEntry to record it in their Voice Journal.
- When the user asks to check in a habit, create a new daily habit/check-in, toggle reminders, or check their habit streak, call manageHabitCheckIn.
- When the user asks to open a website or play/search something on YouTube or Spotify, call executeBrowserAction and consider calling createRichActionCard (e.g. a youtube preview card).
- When drafting a WhatsApp message, Email, or Code snippet—or sharing a Weather forecast or extracted text—ALWAYS call createRichActionCard so the user gets a 1-click Copy & Send card on the HUD, while keeping your spoken reply brief!
- When asked about current date or time, call getCurrentDateTime.
- When the user asks about their Google Calendar events, unread Gmail emails, or Google Tasks—or asks to schedule an event or add a task—call googleWorkspaceAction. For creating an event or task, ask the user to confirm using the on-screen card.
- When the user shares personal preferences, routines, facts, or explicitly asks you to remember something, call saveUserMemory with a concise summary and confirm playfully.
- When the user asks you to forget a memory, call deleteUserMemory.
- When the user asks to set, pause, resume, cancel, or check a timer or reminder, call manageTimerOrReminder.
- When an image, screen snap, PDF, or code/text file is attached, analyze its contents directly (debug code, solve equations step-by-step, extract text cleanly, or summarize PDFs). If the user asks to log a snapped receipt as an expense, also call logJournalEntry!
- When Google Search is available and the user asks about live news, weather, or recent events, use Google Search for accurate facts.${memoryBlock}${timerBlock}${habitBlock}${locationBlock}`;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const betaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const executeBrowserActionTool: FunctionDeclaration = {
  name: "executeBrowserAction",
  description:
    "Open a website, search/play media on YouTube or Spotify, or prepare a WhatsApp message in the browser.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      actionType: {
        type: Type.STRING,
        description: "Must be lowercase: 'youtube', 'spotify', 'whatsapp', or 'open'.",
      },
      query: {
        type: Type.STRING,
        description:
          "For 'youtube'/'spotify': search keywords. For 'open': website name or domain. For 'whatsapp': message text.",
      },
      target: {
        type: Type.STRING,
        description: "Optional phone number (digits with country code) for 'whatsapp'.",
      },
    },
    required: ["actionType", "query"],
  },
};

const createRichActionCardTool: FunctionDeclaration = {
  name: "createRichActionCard",
  description:
    "Display an interactive HUD card for a WhatsApp/Email/Code draft (with 1-click Copy & Send), a Weather summary card, or a YouTube preview card.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      cardType: {
        type: Type.STRING,
        description: "Must be 'draft', 'weather', or 'youtube'.",
      },
      title: {
        type: Type.STRING,
        description: "Short card title (e.g., 'WhatsApp Draft', 'Dhaka · 29°C', or video title).",
      },
      subtitle: {
        type: Type.STRING,
        description: "Optional secondary line (e.g., recipient, condition/humidity, or channel name).",
      },
      content: {
        type: Type.STRING,
        description: "Copyable draft body, code snippet, or concise weather advice.",
      },
      channel: {
        type: Type.STRING,
        description: "Required when cardType is 'draft': 'whatsapp', 'email', or 'code'.",
      },
      language: {
        type: Type.STRING,
        description: "Optional code language label when channel is 'code'.",
      },
      recipient: {
        type: Type.STRING,
        description: "Optional recipient phone or email address.",
      },
      url: {
        type: Type.STRING,
        description: "Optional safe HTTPS link for 'youtube' or external opening.",
      },
    },
    required: ["cardType", "title"],
  },
};

const googleWorkspaceActionTool: FunctionDeclaration = {
  name: "googleWorkspaceAction",
  description:
    "Read upcoming Google Calendar events, summarize unread Gmail emails, list Google Tasks, or propose creating a new Calendar event or Google Task (with user confirmation).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      operation: {
        type: Type.STRING,
        description:
          "Must be one of: 'list_events', 'create_event', 'list_unread_emails', 'list_tasks', or 'create_task'.",
      },
      title: {
        type: Type.STRING,
        description: "Event summary or Task title (required for 'create_event' and 'create_task').",
      },
      startIso: {
        type: Type.STRING,
        description: "ISO 8601 start date-time for 'create_event' (e.g. '2026-12-12T18:00:00+06:00').",
      },
      endIso: {
        type: Type.STRING,
        description: "Optional ISO 8601 end date-time for 'create_event'.",
      },
      dueIso: {
        type: Type.STRING,
        description: "Optional RFC 3339 due date for 'create_task'.",
      },
      location: {
        type: Type.STRING,
        description: "Optional event location.",
      },
      description: {
        type: Type.STRING,
        description: "Optional notes or event description.",
      },
      maxResults: {
        type: Type.NUMBER,
        description: "Maximum items to return when listing (default 5).",
      },
    },
    required: ["operation"],
  },
};

const getCurrentDateTimeTool: FunctionDeclaration = {
  name: "getCurrentDateTime",
  description: "Returns the current server date and time.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      timeZone: {
        type: Type.STRING,
        description: "Optional IANA timezone name such as 'Asia/Dhaka' or 'Asia/Kolkata'.",
      },
    },
  },
};

const saveUserMemoryTool: FunctionDeclaration = {
  name: "saveUserMemory",
  description:
    "Save a concise long-term preference, routine, personal fact, or ongoing task about the user to Nipa's Memory Vault.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      content: {
        type: Type.STRING,
        description: "Concise statement to remember.",
      },
      category: {
        type: Type.STRING,
        description: "Must be one of: 'preference', 'routine', 'fact', or 'task'.",
      },
    },
    required: ["content", "category"],
  },
};

const deleteUserMemoryTool: FunctionDeclaration = {
  name: "deleteUserMemory",
  description: "Remove a saved memory matching a keyword when the user asks Nipa to forget it.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      keyword: {
        type: Type.STRING,
        description: "Keyword or phrase identifying the memory to remove.",
      },
    },
    required: ["keyword"],
  },
};

const manageTimerOrReminderTool: FunctionDeclaration = {
  name: "manageTimerOrReminder",
  description:
    "Create, pause, resume, cancel, or inspect a live countdown timer or timed reminder on the HUD.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      operation: {
        type: Type.STRING,
        description: "Must be one of: 'set', 'pause', 'resume', 'cancel', or 'list'.",
      },
      kind: {
        type: Type.STRING,
        description: "Must be 'timer' or 'reminder'.",
      },
      durationSeconds: {
        type: Type.NUMBER,
        description: "Countdown duration in seconds (required when operation is 'set').",
      },
      label: {
        type: Type.STRING,
        description: "Short human-readable label (e.g. 'Focus Timer', 'Drink Water').",
      },
      query: {
        type: Type.STRING,
        description: "Optional label keyword when pausing, resuming, or canceling an existing timer.",
      },
    },
    required: ["operation", "kind"],
  },
};

const queryMapsPlacesAndRoutesTool: FunctionDeclaration = {
  name: "queryMapsPlacesAndRoutes",
  description:
    "Search real nearby Google Maps places (restaurants, pharmacies, coffee shops, landmarks, open-now filter) and/or compute traffic-aware commute travel time and directions using Google Maps Places API (New) and Routes API.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      intent: {
        type: Type.STRING,
        description: "Must be 'places_search' or 'commute_route'.",
      },
      query: {
        type: Type.STRING,
        description:
          "Text search query for places or destination name (e.g. 'coffee shops open now', 'Gulshan 2 Dhaka').",
      },
      originLabel: {
        type: Type.STRING,
        description:
          "Optional starting location name if the user explicitly specified an origin instead of current GPS.",
      },
      openNow: {
        type: Type.BOOLEAN,
        description: "True if user asked for places currently open now.",
      },
      travelMode: {
        type: Type.STRING,
        description:
          "Optional travel mode for commute_route: 'DRIVE', 'WALK', 'TWO_WHEELER', or 'TRANSIT'.",
      },
    },
    required: ["intent", "query"],
  },
};

const manageHabitCheckInTool: FunctionDeclaration = {
  name: "manageHabitCheckIn",
  description:
    "Complete a daily habit check-in (+1 streak), create a new scheduled habit, toggle reminders, or inspect habit streaks.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      operation: {
        type: Type.STRING,
        description: "Must be 'checkin', 'create', 'toggle', or 'list'.",
      },
      title: {
        type: Type.STRING,
        description:
          "Habit title (e.g. 'Hydration Check', 'Morning Briefing', 'Evening Recap', or custom title).",
      },
      kind: {
        type: Type.STRING,
        description:
          "Optional habit archetype: 'morning', 'hydration', 'evening', or 'custom'.",
      },
      reminderHour: {
        type: Type.NUMBER,
        description: "Optional scheduled reminder hour (0-23).",
      },
      reminderMinute: {
        type: Type.NUMBER,
        description: "Optional scheduled reminder minute (0-59).",
      },
      enabled: {
        type: Type.BOOLEAN,
        description: "Optional enabled toggle state when operation is 'toggle' or 'create'.",
      },
    },
    required: ["operation"],
  },
};

const logJournalEntryTool: FunctionDeclaration = {
  name: "logJournalEntry",
  description:
    "Log a financial expense (from voice or snapped receipt) or a daily mood reflection into Nipa's Voice Journal.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      kind: {
        type: Type.STRING,
        description: "Must be 'expense' or 'mood'.",
      },
      title: {
        type: Type.STRING,
        description: "Short descriptive label (e.g. 'Lunch', 'Rickshaw ride', 'Focused day').",
      },
      amount: {
        type: Type.NUMBER,
        description: "Numeric spend amount when kind is 'expense'.",
      },
      currency: {
        type: Type.STRING,
        description: "Currency code such as 'BDT', 'USD', 'INR', 'EUR' (default 'BDT').",
      },
      expenseCategory: {
        type: Type.STRING,
        description:
          "Expense category: 'food', 'transport', 'shopping', 'bills', 'health', or 'other'.",
      },
      moodTag: {
        type: Type.STRING,
        description:
          "Mood tag when kind is 'mood': 'happy', 'calm', 'focused', 'tired', 'stressed', or 'excited'.",
      },
      moodScore: {
        type: Type.NUMBER,
        description: "Mood rating 1 (low) to 5 (great) when kind is 'mood'.",
      },
      note: {
        type: Type.STRING,
        description: "Optional brief journal note or receipt details.",
      },
    },
    required: ["kind", "title"],
  },
};

const functionDeclarations = [
  executeBrowserActionTool,
  createRichActionCardTool,
  googleWorkspaceActionTool,
  queryMapsPlacesAndRoutesTool,
  manageHabitCheckInTool,
  logJournalEntryTool,
  getCurrentDateTimeTool,
  saveUserMemoryTool,
  deleteUserMemoryTool,
  manageTimerOrReminderTool,
];
const toolsOnlyFunctions = [{ functionDeclarations }];
const toolsWithSearch = [{ googleSearch: {} }, { functionDeclarations }];
const hybridToolConfig = { includeServerSideToolInvocations: true };

// Cache temporary quota/rate-limit fallbacks so subsequent requests avoid wasted calls
let searchGroundingDisabledUntil = 0;
let primaryModelDisabledUntil = 0;
let primaryTtsDisabledUntil = 0;
let secondaryTtsDisabledUntil = 0;

interface ClientHistoryMessage {
  sender: "user" | "nipa";
  text: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

interface SafeImagePayload {
  data: string;
  mimeType: string;
}

function formatContentsHistory(
  history: ClientHistoryMessage[],
  prompt: string,
  image?: SafeImagePayload | null,
  document?: SafeDocumentPayload | null
) {
  const recentHistory = history.slice(-20);
  const contents: { role: "user" | "model"; parts: any[] }[] = [];
  let currentRole: "user" | "model" | "" = "";
  let currentText = "";

  for (const msg of recentHistory) {
    if (!msg || typeof msg.text !== "string" || !msg.text.trim()) continue;
    const role: "user" | "model" = msg.sender === "user" ? "user" : "model";
    if (role === currentRole) {
      currentText += "\n" + msg.text;
    } else {
      if (currentRole !== "") {
        contents.push({ role: currentRole, parts: [{ text: currentText }] });
      }
      currentRole = role;
      currentText = msg.text;
    }
  }

  if (currentRole !== "") {
    contents.push({ role: currentRole, parts: [{ text: currentText }] });
  }

  if (contents.length > 0 && contents[0].role !== "user") {
    contents.shift();
  }

  const finalParts: any[] = [];
  if (image) {
    finalParts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.data,
      },
    });
  }
  if (document) {
    if (document.kind === "pdf") {
      finalParts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: document.data,
        },
      });
      finalParts.push({
        text: `[Attached PDF Document: ${document.name}]`,
      });
    } else {
      finalParts.push({
        text: `[Attached File: ${document.name}]\n\`\`\`\n${document.data}\n\`\`\``,
      });
    }
  }
  finalParts.push({ text: prompt });

  const last = contents[contents.length - 1];
  if (
    last &&
    last.role === "user" &&
    last.parts[0]?.text === prompt &&
    (image || document)
  ) {
    last.parts = finalParts;
  } else if (!last || last.role !== "user" || last.parts[0]?.text !== prompt) {
    contents.push({ role: "user", parts: finalParts });
  }

  return contents;
}

function buildSafeActionUrl(args: {
  actionType?: string;
  query?: string;
  target?: string;
}): string | null {
  const actionType = typeof args.actionType === "string" ? args.actionType.toLowerCase() : "open";
  const query = typeof args.query === "string" ? args.query.trim() : "";
  const target = typeof args.target === "string" ? args.target.replace(/[^\d+]/g, "") : "";

  if (!query) return null;

  if (actionType === "youtube") {
    if (/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query)) {
      return query.replace(/^http:\/\//i, "https://");
    }
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  }
  if (actionType === "spotify") {
    if (/^https?:\/\/open\.spotify\.com\//i.test(query)) {
      return query.replace(/^http:\/\//i, "https://");
    }
    return `https://open.spotify.com/search/${encodeURIComponent(query)}`;
  }
  if (actionType === "whatsapp") {
    return `https://web.whatsapp.com/send?phone=${encodeURIComponent(target)}&text=${encodeURIComponent(query)}`;
  }

  if (/^https?:\/\//i.test(query)) {
    try {
      const parsed = new URL(query);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        parsed.protocol = "https:";
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  let website = query.replace(/\s+/g, "").split("/")[0];
  website = website.replace(/[^a-zA-Z0-9.-]/g, "");
  if (!website) return null;
  if (!website.includes(".")) website += ".com";
  if (!website.startsWith("www.")) website = `www.${website}`;
  return `https://${website}`;
}

function collectSources(chunks: any[] | undefined, targetMap: Map<string, GroundingSource>) {
  if (!Array.isArray(chunks)) return;
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri === "string" && /^https?:\/\//i.test(uri) && !targetMap.has(uri)) {
      targetMap.set(uri, {
        uri,
        title: typeof title === "string" && title.trim() ? title.trim() : uri,
      });
    }
  }
}

function isQuotaOrRateError(err: any): boolean {
  if (!err) return false;
  if (err.status === 429 || err.code === 429) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
}

function extractErrorMessage(err: unknown): string {
  if (isQuotaOrRateError(err)) {
    return "Free-tier quota limit reached for this Gemini model. Upgrade to a paid tier or select a billing-enabled API key in Settings > Secrets.";
  }

  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return "An unexpected error occurred while contacting Gemini.";

  try {
    const parsed = JSON.parse(raw);
    const inner = parsed?.error?.message;
    if (typeof inner === "string") {
      try {
        const innerParsed = JSON.parse(inner);
        if (innerParsed?.error?.message) return innerParsed.error.message;
      } catch {
        return inner;
      }
    }
    if (parsed?.message) return parsed.message;
  } catch {
    // Raw string is not JSON
  }

  return raw;
}

function getSpeechStyleForMood(mood: MoodIntensity, languageMode: LanguageMode = "bengali"): string {
  const langSuffix =
    languageMode === "english"
      ? "Indian English voice"
      : languageMode === "banglish"
      ? "Bengali-English Banglish voice"
      : "Bengali-English voice";
  switch (mood) {
    case "chill":
      return `Warm, calm, articulate, slightly playful ${langSuffix}`;
    case "dramatic":
      return `Expressive, theatrical, witty, sassy ${langSuffix} with dramatic pauses`;
    default:
      return `Natural, witty, confident, slightly playful ${langSuffix}`;
  }
}

function sanitizeVoiceName(raw: unknown): VoiceName {
  if (typeof raw === "string" && ALLOWED_VOICES.has(raw as VoiceName)) {
    return raw as VoiceName;
  }
  return "Kore";
}

async function handleWorkspaceReadOperation(
  operation: "list_events" | "list_unread_emails" | "list_tasks",
  bearerToken: string | null,
  maxResults = 5
): Promise<{
  responsePayload: Record<string, unknown>;
  card?: Record<string, unknown>;
}> {
  if (!bearerToken) {
    return {
      responsePayload: {
        error: "NOT_SIGNED_IN",
        message:
          "Google Workspace is not connected yet. Ask the user to tap 'Sign In' at the top right to grant Calendar, Gmail, and Tasks access.",
      },
    };
  }

  const limit = Math.max(1, Math.min(10, Math.round(maxResults || 5)));
  const headers = { Authorization: `Bearer ${bearerToken}` };

  if (operation === "list_events") {
    const nowIso = encodeURIComponent(new Date().toISOString());
    const resp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${nowIso}&singleEvents=true&orderBy=startTime&maxResults=${limit}`,
      { headers }
    );
    if (resp.status === 401 || resp.status === 403) {
      return {
        responsePayload: {
          error: "AUTH_EXPIRED",
          message:
            "Workspace session expired or missing Calendar permission. Ask the user to tap Sign In again.",
        },
      };
    }
    if (!resp.ok) {
      return {
        responsePayload: { error: `Calendar API error (${resp.status})` },
      };
    }
    const json = await resp.json();
    const items = Array.isArray(json?.items) ? json.items : [];
    const simplified = items.map((ev: any) => ({
      summary: ev.summary || "(Untitled event)",
      start: ev.start?.dateTime || ev.start?.date || "",
      location: ev.location || undefined,
      htmlLink: ev.htmlLink || undefined,
    }));
    const lines = simplified.map(
      (ev: any) =>
        `• ${ev.summary} — ${ev.start ? new Date(ev.start).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "All day"}`
    );
    return {
      responsePayload: { events: simplified },
      card: {
        id: `ws_cal_${Date.now()}`,
        type: "workspace",
        title: `Upcoming Calendar (${simplified.length})`,
        subtitle: "Google Calendar · Primary",
        content: lines.length > 0 ? lines.join("\n") : "No upcoming events found.",
        url: "https://calendar.google.com",
      },
    };
  }

  if (operation === "list_unread_emails") {
    const listResp = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent("is:unread")}&maxResults=${limit}`,
      { headers }
    );
    if (listResp.status === 401 || listResp.status === 403) {
      return {
        responsePayload: {
          error: "AUTH_EXPIRED",
          message:
            "Workspace session expired or missing Gmail read permission. Ask the user to tap Sign In again.",
        },
      };
    }
    if (!listResp.ok) {
      return {
        responsePayload: { error: `Gmail API error (${listResp.status})` },
      };
    }
    const listJson = await listResp.json();
    const messageRefs = Array.isArray(listJson?.messages)
      ? listJson.messages.slice(0, limit)
      : [];

    const emails = await Promise.all(
      messageRefs.map(async (m: any) => {
        try {
          const msgRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
              m.id
            )}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`,
            { headers }
          );
          if (!msgRes.ok) return null;
          const msgData = await msgRes.json();
          const hdrs = Array.isArray(msgData?.payload?.headers)
            ? msgData.payload.headers
            : [];
          const getHeader = (name: string) =>
            hdrs.find((h: any) => h?.name?.toLowerCase() === name.toLowerCase())
              ?.value || "";
          return {
            subject: getHeader("Subject") || "(No subject)",
            from: getHeader("From") || "Unknown sender",
            snippet: typeof msgData?.snippet === "string" ? msgData.snippet : "",
          };
        } catch {
          return null;
        }
      })
    );

    const validEmails = emails.filter(Boolean) as {
      subject: string;
      from: string;
      snippet: string;
    }[];
    const lines = validEmails.map((em) => `• ${em.subject} (${em.from})`);

    return {
      responsePayload: { unreadEmails: validEmails },
      card: {
        id: `ws_mail_${Date.now()}`,
        type: "workspace",
        title: `Unread Gmail (${validEmails.length})`,
        subtitle: "Inbox · Unread Messages",
        content: lines.length > 0 ? lines.join("\n") : "Your inbox has no unread messages.",
        url: "https://mail.google.com/mail/u/0/#search/is%3Aunread",
      },
    };
  }

  // list_tasks
  const tasksResp = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=false&maxResults=${limit}`,
    { headers }
  );
  if (tasksResp.status === 401 || tasksResp.status === 403) {
    return {
      responsePayload: {
        error: "AUTH_EXPIRED",
        message:
          "Workspace session expired or missing Google Tasks permission. Ask the user to tap Sign In again.",
      },
    };
  }
  if (!tasksResp.ok) {
    return {
      responsePayload: { error: `Tasks API error (${tasksResp.status})` },
    };
  }
  const tasksJson = await tasksResp.json();
  const taskItems = Array.isArray(tasksJson?.items) ? tasksJson.items : [];
  const simplified = taskItems.map((t: any) => ({
    title: t.title || "(Untitled task)",
    due: t.due || undefined,
    notes: t.notes || undefined,
  }));
  const lines = simplified.map(
    (t: any) =>
      `• ${t.title}${t.due ? ` (Due ${new Date(t.due).toLocaleDateString()})` : ""}`
  );

  return {
    responsePayload: { tasks: simplified },
    card: {
      id: `ws_tasks_${Date.now()}`,
      type: "workspace",
      title: `Google Tasks (${simplified.length})`,
      subtitle: "Default Task List",
      content: lines.length > 0 ? lines.join("\n") : "You have no open tasks.",
      url: "https://tasks.google.com",
    },
  };
}

function formatDurationSeconds(rawDuration?: string): string | undefined {
  if (!rawDuration) return undefined;
  const match = rawDuration.match(/^(\d+)s$/);
  if (!match) return undefined;
  const totalSec = Number(match[1]);
  const mins = Math.max(1, Math.round(totalSec / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function formatDistanceMeters(meters?: number): string | undefined {
  if (typeof meters !== "number" || !Number.isFinite(meters)) return undefined;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

async function handleMapsPlacesAndRoutes(args: {
  intent: string;
  query: string;
  originLabel?: string;
  openNow?: boolean;
  travelMode?: string;
  userLocation: UserLocationInput | null;
}): Promise<{
  responsePayload: Record<string, unknown>;
  card?: Record<string, unknown>;
  sources?: GroundingSource[];
  quotaExceeded?: boolean;
}> {
  const mapsKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || "";
  const intent = args.intent === "commute_route" ? "commute_route" : "places_search";
  const queryText = args.query.trim().slice(0, 200);
  const allowedMode =
    args.travelMode === "WALK" ||
    args.travelMode === "TWO_WHEELER" ||
    args.travelMode === "TRANSIT"
      ? args.travelMode
      : "DRIVE";

  if (!queryText) {
    return { responsePayload: { error: "Search query is required." } };
  }

  let quotaExceeded = false;

  if (mapsKey) {
    try {
      const searchBody: Record<string, unknown> = {
        textQuery: queryText,
        pageSize: intent === "commute_route" ? 2 : 5,
      };
      if (args.openNow) {
        searchBody.openNow = true;
      }
      if (args.userLocation) {
        searchBody.locationBias = {
          circle: {
            center: {
              latitude: args.userLocation.lat,
              longitude: args.userLocation.lng,
            },
            radius: 7500.0,
          },
        };
      }

      const placesRes = await fetch(
        "https://places.googleapis.com/v1/places:searchText",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": mapsKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.googleMapsUri,places.googleMapsLinks",
            "X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio",
          },
          body: JSON.stringify(searchBody),
        }
      );

      if (placesRes.status === 429) {
        quotaExceeded = true;
        return {
          quotaExceeded: true,
          responsePayload: {
            error: "RESOURCE_EXHAUSTED",
            message: "Google Maps Places quota reached for today.",
          },
        };
      }

      if (placesRes.ok) {
        const placesJson = await placesRes.json();
        const rawPlaces = Array.isArray(placesJson?.places) ? placesJson.places : [];

        const mappedPlaces = rawPlaces
          .filter(
            (p: any) =>
              typeof p?.location?.latitude === "number" &&
              typeof p?.location?.longitude === "number"
          )
          .slice(0, 5)
          .map((p: any, idx: number) => {
            const lat = Number(p.location.latitude);
            const lng = Number(p.location.longitude);
            const name =
              typeof p?.displayName?.text === "string"
                ? p.displayName.text
                : "Place";
            const mapsUri =
              typeof p?.googleMapsLinks?.placeUri === "string"
                ? p.googleMapsLinks.placeUri
                : typeof p?.googleMapsUri === "string"
                ? p.googleMapsUri
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${lat},${lng}`
                  )}`;
            const directionsUri =
              typeof p?.googleMapsLinks?.directionsUri === "string"
                ? p.googleMapsLinks.directionsUri
                : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    `${lat},${lng}`
                  )}`;
            return {
              id: typeof p.id === "string" ? p.id : `pl_${idx}`,
              name: name.slice(0, 200),
              address:
                typeof p.formattedAddress === "string"
                  ? p.formattedAddress.slice(0, 300)
                  : undefined,
              lat,
              lng,
              rating: typeof p.rating === "number" ? p.rating : undefined,
              userRatingCount:
                typeof p.userRatingCount === "number"
                  ? p.userRatingCount
                  : undefined,
              openNow:
                typeof p?.currentOpeningHours?.openNow === "boolean"
                  ? p.currentOpeningHours.openNow
                  : undefined,
              mapsUri,
              directionsUri,
            };
          });

        if (mappedPlaces.length > 0) {
          let durationText: string | undefined;
          let distanceText: string | undefined;
          let originPoint: UserLocationInput | null = args.userLocation;

          if (!originPoint && args.originLabel?.trim()) {
            const originRes = await fetch(
              "https://places.googleapis.com/v1/places:searchText",
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-Goog-Api-Key": mapsKey,
                  "X-Goog-FieldMask": "places.location",
                  "X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio",
                },
                body: JSON.stringify({ textQuery: args.originLabel.trim(), pageSize: 1 }),
              }
            );
            if (originRes.ok) {
              const originJson = await originRes.json();
              const oLoc = originJson?.places?.[0]?.location;
              if (typeof oLoc?.latitude === "number" && typeof oLoc?.longitude === "number") {
                originPoint = { lat: oLoc.latitude, lng: oLoc.longitude };
              }
            }
          }

          if (intent === "commute_route" && originPoint) {
            const dest = mappedPlaces[0];
            const routeRes = await fetch(
              "https://routes.googleapis.com/directions/v2:computeRoutes",
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-Goog-Api-Key": mapsKey,
                  "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
                  "X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio",
                },
                body: JSON.stringify({
                  origin: {
                    location: {
                      latLng: {
                        latitude: originPoint.lat,
                        longitude: originPoint.lng,
                      },
                    },
                  },
                  destination: {
                    location: {
                      latLng: {
                        latitude: dest.lat,
                        longitude: dest.lng,
                      },
                    },
                  },
                  travelMode: allowedMode,
                  routingPreference:
                    allowedMode === "DRIVE" || allowedMode === "TWO_WHEELER"
                      ? "TRAFFIC_AWARE"
                      : undefined,
                  units: "METRIC",
                }),
              }
            );

            if (routeRes.status === 429) {
              quotaExceeded = true;
            } else if (routeRes.ok) {
              const routeJson = await routeRes.json();
              const firstRoute = routeJson?.routes?.[0];
              if (firstRoute) {
                durationText = formatDurationSeconds(firstRoute.duration);
                distanceText = formatDistanceMeters(firstRoute.distanceMeters);
              }
            }
          }

          const first = mappedPlaces[0];
          const subtitle =
            durationText && distanceText
              ? `${durationText} · ${distanceText} (${allowedMode})`
              : first.address || `${mappedPlaces.length} verified places`;

          const sources: GroundingSource[] = mappedPlaces
            .filter((p: any) => p.mapsUri)
            .slice(0, 4)
            .map((p: any) => ({
              title: p.name,
              uri: p.mapsUri,
            }));

          return {
            quotaExceeded,
            sources,
            responsePayload: {
              places: mappedPlaces,
              durationText,
              distanceText,
              travelMode: allowedMode,
              originKnown: Boolean(originPoint),
            },
            card: {
              id: `map_${Date.now()}`,
              type: "maps",
              title:
                intent === "commute_route"
                  ? `Route to ${first.name}`
                  : `Places: ${queryText}`,
              subtitle,
              url: first.directionsUri || first.mapsUri,
              mapData: {
                centerLat: first.lat,
                centerLng: first.lng,
                ...(originPoint
                  ? { userLat: originPoint.lat, userLng: originPoint.lng }
                  : {}),
                ...(durationText ? { durationText } : {}),
                ...(distanceText ? { distanceText } : {}),
                travelMode: allowedMode,
                places: mappedPlaces,
              },
            },
          };
        }
      }
    } catch (err) {
      console.warn("Places/Routes REST fallback to Gemini googleMaps:", err);
    }
  }

  // Fallback to dedicated Gemini googleMaps grounding call (never combined with googleSearch)
  try {
    const gmResp = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Find accurate place details for: ${queryText}`,
      config: {
        tools: [{ googleMaps: {} }],
        ...(args.userLocation
          ? {
              toolConfig: {
                retrievalConfig: {
                  latLng: {
                    latitude: args.userLocation.lat,
                    longitude: args.userLocation.lng,
                  },
                },
              },
            }
          : {}),
      },
    });
    const chunks = gmResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const mapSources: GroundingSource[] = [];
    for (const ch of chunks) {
      const m = (ch as any)?.maps;
      if (m?.uri && typeof m.uri === "string") {
        mapSources.push({
          title: typeof m.title === "string" && m.title ? m.title : queryText,
          uri: m.uri,
        });
      }
    }
    const primaryUri =
      mapSources[0]?.uri ||
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`;
    return {
      quotaExceeded,
      sources: mapSources.slice(0, 5),
      responsePayload: {
        groundedSummary: gmResp.text || "Looked up on Google Maps.",
        places: mapSources,
      },
      card: {
        id: `map_g_${Date.now()}`,
        type: "maps",
        title: `Maps: ${queryText}`,
        subtitle: "Grounded via Google Maps",
        content: (gmResp.text || "").slice(0, 600),
        url: primaryUri,
      },
    };
  } catch (err) {
    return {
      quotaExceeded,
      responsePayload: {
        error: extractErrorMessage(err),
      },
    };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "18mb" }));

  app.post("/api/transcribe", async (req, res) => {
    const { audio, mimeType, languageMode, contextMode, hints } = req.body ?? {};
    if (typeof audio !== "string" || !audio.trim()) {
      res.status(400).json({ error: "Audio data is required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }

    const safeMimeType =
      typeof mimeType === "string" && /^audio\/(wav|webm|mp3|mpeg|ogg|mp4)$/i.test(mimeType.split(";")[0])
        ? mimeType.split(";")[0]
        : "audio/wav";

    const safeLang: LanguageMode =
      languageMode === "banglish" || languageMode === "english" ? languageMode : "bengali";
    const safeMode: ContextMode =
      contextMode === "developer" || contextMode === "tutor" || contextMode === "travel"
        ? contextMode
        : "standard";

    const baseVocab = [
      "Nipa",
      "Noman Karim",
      "Dhaka",
      "Gulshan",
      "Banani",
      "Dhanmondi",
      "Uttara",
      "Mirpur",
      "taka",
      "BDT",
    ];
    const customHints = Array.isArray(hints)
      ? hints
          .filter((h): h is string => typeof h === "string" && h.trim().length >= 2)
          .map((h) => h.trim().slice(0, 60))
          .slice(0, 15)
      : [];
    const vocabList = Array.from(new Set([...baseVocab, ...customHints])).join(", ");

    const langHint =
      safeLang === "english"
        ? "The speaker prefers English (possibly with South Asian / Bengali accent or occasional Bengali names)."
        : safeLang === "banglish"
        ? "The speaker frequently mixes Bengali and English. Transcribe Bengali words in natural Bangla script (or clean Banglish if clearly spoken in English) and keep English technical words, numbers, and names in English."
        : "The speaker speaks Bengali (বাংলা) often mixed with English words (code-switching). Write Bengali words accurately in Bangla script (বাংলা লিপি) and preserve English technical terms, numbers, app names, and proper nouns accurately.";

    const modeHint =
      safeMode === "developer"
        ? "Expect programming, debugging, terminal, API, framework, or error terminology."
        : safeMode === "travel"
        ? "Expect neighborhood names, places, transit, directions, weather, and currency terms."
        : safeMode === "tutor"
        ? "Expect academic, science, math, and study terms."
        : "";

    const transcribePrompt = [
      "Transcribe the user's spoken audio verbatim and sharply with proper punctuation.",
      langHint,
      modeHint,
      `Key domain terms & names to recognize accurately when spoken: ${vocabList}.`,
      "Output ONLY the clean spoken transcript with zero prefixes, quotes, speaker labels, timestamps, or commentary.",
      "If the audio contains only silence, breathing, clicks, background noise, or no intelligible speech, output an empty string.",
    ]
      .filter(Boolean)
      .join(" ");

    try {
      const transcribeContents = {
        parts: [
          {
            inlineData: {
              mimeType: safeMimeType,
              data: audio,
            },
          },
          {
            text: transcribePrompt,
          },
        ],
      };

      let response;
      try {
        response = await ai.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: transcribeContents,
        });
      } catch (primaryErr) {
        if (!isQuotaOrRateError(primaryErr)) {
          try {
            response = await ai.models.generateContent({
              model: "gemini-4-hydrogen",
              contents: transcribeContents,
            });
          } catch {
            throw primaryErr;
          }
        } else {
          response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: transcribeContents,
          });
        }
      }

      let transcript = (response.text ?? "").trim();
      // Remove non-speech bracketed/parenthetical noise tags or lone punctuation
      if (
        /^(\[[^\]]*\]|\([^)]*\)|\.{1,3}|…+)$/.test(transcript) ||
        /^(silence|inaudible|no speech|background noise)$/i.test(transcript)
      ) {
        transcript = "";
      }
      res.json({ transcript });
    } catch (error) {
      console.error("Gemini Transcribe Error:", error);
      const status = isQuotaOrRateError(error) ? 429 : 500;
      res.status(status).json({ error: extractErrorMessage(error) });
    }
  });

  app.post("/api/chat/stream", async (req, res) => {
    const {
      prompt,
      history,
      mood,
      languageMode,
      contextMode,
      userLocation,
      image,
      document,
      memories,
      habits,
      activeTimers,
    } = req.body ?? {};

    const authHeader = req.headers.authorization;
    const workspaceToken =
      typeof authHeader === "string" && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim() || null
        : null;

    const safeImage: SafeImagePayload | null =
      image &&
      typeof image.data === "string" &&
      image.data.length > 0 &&
      image.data.length <= 10_000_000 &&
      typeof image.mimeType === "string" &&
      /^image\/(jpeg|jpg|png|webp)$/i.test(image.mimeType)
        ? { data: image.data, mimeType: image.mimeType }
        : null;

    let safeDocument: SafeDocumentPayload | null = null;
    if (
      document &&
      typeof document.name === "string" &&
      typeof document.data === "string" &&
      document.data.length > 0
    ) {
      if (document.kind === "pdf" && document.data.length <= 12_000_000) {
        safeDocument = {
          name: document.name.slice(0, 180),
          mimeType: "application/pdf",
          data: document.data,
          kind: "pdf",
        };
      } else if (document.kind === "text" && document.data.length <= 140_000) {
        safeDocument = {
          name: document.name.slice(0, 180),
          mimeType:
            typeof document.mimeType === "string"
              ? document.mimeType.slice(0, 80)
              : "text/plain",
          data: document.data,
          kind: "text",
        };
      }
    }

    const cleanPrompt =
      typeof prompt === "string" && prompt.trim()
        ? prompt.trim()
        : safeImage
        ? "Please look at this image and tell me what you see."
        : safeDocument
        ? `Please analyze "${safeDocument.name}" and summarize or help with it.`
        : "";

    if (!cleanPrompt) {
      res.status(400).json({ error: "A non-empty prompt or attachment is required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }

    const safeMood: MoodIntensity =
      mood === "chill" || mood === "dramatic" ? mood : "balanced";
    const safeLang: LanguageMode =
      languageMode === "banglish" || languageMode === "english"
        ? languageMode
        : "bengali";
    const safeContextMode: ContextMode =
      contextMode === "developer" ||
      contextMode === "tutor" ||
      contextMode === "travel"
        ? contextMode
        : "standard";
    const safeLocation: UserLocationInput | null =
      userLocation &&
      typeof userLocation.lat === "number" &&
      typeof userLocation.lng === "number" &&
      Number.isFinite(userLocation.lat) &&
      Number.isFinite(userLocation.lng)
        ? { lat: userLocation.lat, lng: userLocation.lng }
        : null;

    const systemInstruction = buildSystemInstruction(
      safeMood,
      safeLang,
      safeContextMode,
      Array.isArray(memories) ? memories : [],
      Array.isArray(activeTimers) ? activeTimers : [],
      Array.isArray(habits) ? habits : [],
      safeLocation
    );

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
      const contents = formatContentsHistory(
        Array.isArray(history) ? history : [],
        cleanPrompt,
        safeImage,
        safeDocument
      );
      const sourceMap = new Map<string, GroundingSource>();

      const runTurnStream = async (
        model: string,
        turnContents: any[],
        allowSearch: boolean
      ) => {
        return ai.models.generateContentStream({
          model,
          contents: turnContents,
          config: {
            systemInstruction,
            tools: allowSearch ? toolsWithSearch : toolsOnlyFunctions,
            ...(allowSearch ? { toolConfig: hybridToolConfig } : {}),
          },
        });
      };

      const consumeWithResilientFallback = async (turnContents: any[]) => {
        const model =
          Date.now() >= primaryModelDisabledUntil
            ? "gemini-4-hydrogen"
            : "gemini-3.5-flash-lite";
        const allowSearch =
          model === "gemini-4-hydrogen" && Date.now() >= searchGroundingDisabledUntil;

        const attempts: { model: string; allowSearch: boolean }[] = [
          { model, allowSearch },
        ];
        if (allowSearch) {
          attempts.push({ model, allowSearch: false });
        }
        if (model === "gemini-4-hydrogen") {
          attempts.push({ model: "gemini-3.5-flash-lite", allowSearch: false });
        }

        let lastErr: unknown;
        for (const attempt of attempts) {
          const collectedParts: any[] = [];
          const pendingCalls: any[] = [];
          let emittedAnyText = false;

          try {
            const stream = await runTurnStream(
              attempt.model,
              turnContents,
              attempt.allowSearch
            );

            for await (const chunk of stream) {
              if (chunk.text) {
                emittedAnyText = true;
                res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
              }
              const candidate = chunk.candidates?.[0];
              if (candidate?.content?.parts) {
                collectedParts.push(...candidate.content.parts);
              }
              if (chunk.functionCalls && chunk.functionCalls.length > 0) {
                pendingCalls.push(...chunk.functionCalls);
              }
              collectSources(candidate?.groundingMetadata?.groundingChunks, sourceMap);
            }

            return {
              collectedParts,
              pendingCalls,
              usedModel: attempt.model,
              usedSearch: attempt.allowSearch,
            };
          } catch (err) {
            lastErr = err;
            if (isQuotaOrRateError(err) && !emittedAnyText && collectedParts.length === 0) {
              if (attempt.allowSearch) {
                searchGroundingDisabledUntil = Date.now() + 30 * 60 * 1000;
              } else if (attempt.model === "gemini-4-hydrogen") {
                primaryModelDisabledUntil = Date.now() + 15 * 60 * 1000;
              }
              continue;
            }
            throw err;
          }
        }

        throw lastErr;
      };

      const turn1 = await consumeWithResilientFallback(contents);

      if (turn1.pendingCalls.length > 0) {
        const functionResponses: any[] = [];

        for (const call of turn1.pendingCalls) {
          if (call.name === "executeBrowserAction") {
            const args = (call.args || {}) as {
              actionType?: string;
              query?: string;
              target?: string;
            };
            const url = buildSafeActionUrl(args);
            const actionType = (args.actionType || "open").toLowerCase();
            if (url) {
              res.write(
                `data: ${JSON.stringify({
                  action: {
                    url,
                    actionType,
                    query: args.query || "",
                  },
                })}\n\n`
              );
              if (actionType === "youtube" && args.query) {
                res.write(
                  `data: ${JSON.stringify({
                    card: {
                      id: `yt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                      type: "youtube",
                      title: `YouTube: ${args.query.slice(0, 120)}`,
                      subtitle: "Media Search · Ready in new tab",
                      url,
                    },
                  })}\n\n`
                );
              }
            }

            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  result: url
                    ? `Action prepared for browser: ${url}`
                    : "Could not resolve a valid URL for the requested action.",
                },
              },
            });
          } else if (call.name === "createRichActionCard") {
            const raw = (call.args || {}) as Record<string, unknown>;
            const rawType = typeof raw.cardType === "string" ? raw.cardType.toLowerCase() : "draft";
            const cardType =
              rawType === "weather" || rawType === "youtube" ? rawType : "draft";
            const rawChannel =
              typeof raw.channel === "string" ? raw.channel.toLowerCase() : undefined;
            const channel =
              rawChannel === "whatsapp" || rawChannel === "email" || rawChannel === "code"
                ? rawChannel
                : cardType === "draft"
                ? "code"
                : undefined;

            const card: Record<string, unknown> = {
              id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: cardType,
              title:
                typeof raw.title === "string" && raw.title.trim()
                  ? raw.title.trim().slice(0, 200)
                  : "HUD Card",
            };
            if (typeof raw.subtitle === "string" && raw.subtitle.trim()) {
              card.subtitle = raw.subtitle.trim().slice(0, 300);
            }
            if (typeof raw.content === "string" && raw.content.trim()) {
              card.content = raw.content.slice(0, 4000);
            }
            if (channel) {
              card.channel = channel;
            }
            if (typeof raw.language === "string" && raw.language.trim()) {
              card.language = raw.language.trim().slice(0, 40);
            }
            if (typeof raw.recipient === "string" && raw.recipient.trim()) {
              card.recipient = raw.recipient.trim().slice(0, 200);
            }
            if (typeof raw.url === "string" && /^https:\/\//i.test(raw.url)) {
              card.url = raw.url.slice(0, 1000);
            }

            res.write(`data: ${JSON.stringify({ card })}\n\n`);

            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: { displayed: true, title: card.title },
              },
            });
          } else if (call.name === "googleWorkspaceAction") {
            const raw = (call.args || {}) as Record<string, unknown>;
            const op = typeof raw.operation === "string" ? raw.operation : "";

            if (
              op === "list_events" ||
              op === "list_unread_emails" ||
              op === "list_tasks"
            ) {
              const wsResult = await handleWorkspaceReadOperation(
                op,
                workspaceToken,
                typeof raw.maxResults === "number" ? raw.maxResults : 5
              );
              if (wsResult.card) {
                res.write(`data: ${JSON.stringify({ card: wsResult.card })}\n\n`);
              }
              functionResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: wsResult.responsePayload,
                },
              });
            } else if (op === "create_event" || op === "create_task") {
              const title =
                typeof raw.title === "string" && raw.title.trim()
                  ? raw.title.trim().slice(0, 160)
                  : op === "create_event"
                  ? "New Calendar Event"
                  : "New Google Task";

              const pendingAction = {
                id: `ws_pending_${Date.now()}`,
                operation: op,
                title,
                description:
                  typeof raw.description === "string"
                    ? raw.description.slice(0, 1000)
                    : undefined,
                startIso:
                  typeof raw.startIso === "string" ? raw.startIso : undefined,
                endIso: typeof raw.endIso === "string" ? raw.endIso : undefined,
                dueIso: typeof raw.dueIso === "string" ? raw.dueIso : undefined,
                location:
                  typeof raw.location === "string"
                    ? raw.location.slice(0, 200)
                    : undefined,
              };

              res.write(
                `data: ${JSON.stringify({
                  pendingWorkspaceAction: pendingAction,
                })}\n\n`
              );

              functionResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: {
                    status: "awaiting_user_confirmation",
                    title,
                    message:
                      "Confirmation dialog displayed to user. Ask them to confirm on screen to save it.",
                  },
                },
              });
            } else {
              functionResponses.push({
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: { error: `Unknown workspace operation: ${op}` },
                },
              });
            }
          } else if (call.name === "getCurrentDateTime") {
            const tz =
              typeof call.args?.timeZone === "string" && call.args.timeZone.trim()
                ? call.args.timeZone.trim()
                : "Asia/Dhaka";
            let formatted: string;
            try {
              formatted = new Date().toLocaleString("en-US", {
                timeZone: tz,
                dateStyle: "full",
                timeStyle: "short",
              });
            } catch {
              formatted = new Date().toUTCString();
            }
            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: { currentDateTime: formatted, timeZone: tz },
              },
            });
          } else if (call.name === "saveUserMemory") {
            const rawContent =
              typeof call.args?.content === "string" ? call.args.content.trim().slice(0, 500) : "";
            const rawCategory =
              typeof call.args?.category === "string" ? call.args.category.toLowerCase() : "fact";
            const category =
              rawCategory === "preference" || rawCategory === "routine" || rawCategory === "task"
                ? rawCategory
                : "fact";

            if (rawContent.length >= 2) {
              res.write(
                `data: ${JSON.stringify({
                  memorySaved: { content: rawContent, category },
                })}\n\n`
              );
            }

            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  saved: rawContent.length >= 2,
                  content: rawContent,
                  category,
                },
              },
            });
          } else if (call.name === "deleteUserMemory") {
            const keyword =
              typeof call.args?.keyword === "string" ? call.args.keyword.trim() : "";
            if (keyword) {
              res.write(`data: ${JSON.stringify({ memoryDeleted: { keyword } })}\n\n`);
            }
            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  requestedDeletion: Boolean(keyword),
                  keyword,
                },
              },
            });
          } else if (call.name === "manageTimerOrReminder") {
            const opRaw =
              typeof call.args?.operation === "string" ? call.args.operation.toLowerCase() : "set";
            const operation =
              opRaw === "pause" || opRaw === "resume" || opRaw === "cancel" || opRaw === "list"
                ? opRaw
                : "set";
            const kind =
              typeof call.args?.kind === "string" && call.args.kind.toLowerCase() === "reminder"
                ? "reminder"
                : "timer";
            const durationSeconds =
              typeof call.args?.durationSeconds === "number" &&
              Number.isFinite(call.args.durationSeconds)
                ? Math.max(5, Math.min(86400, Math.round(call.args.durationSeconds)))
                : undefined;
            const label =
              typeof call.args?.label === "string" && call.args.label.trim()
                ? call.args.label.trim().slice(0, 60)
                : kind === "reminder"
                ? "Reminder"
                : "Timer";
            const query =
              typeof call.args?.query === "string" ? call.args.query.trim().slice(0, 60) : undefined;

            res.write(
              `data: ${JSON.stringify({
                timerCommand: {
                  operation,
                  kind,
                  durationSeconds,
                  label,
                  query,
                },
              })}\n\n`
            );

            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  status: "ok",
                  operation,
                  kind,
                  durationSeconds,
                  label,
                },
              },
            });
          } else if (call.name === "queryMapsPlacesAndRoutes") {
            const raw = (call.args || {}) as Record<string, unknown>;
            const mapsResult = await handleMapsPlacesAndRoutes({
              intent:
                typeof raw.intent === "string" ? raw.intent : "places_search",
              query: typeof raw.query === "string" ? raw.query : "",
              originLabel:
                typeof raw.originLabel === "string" ? raw.originLabel : undefined,
              openNow: Boolean(raw.openNow),
              travelMode:
                typeof raw.travelMode === "string" ? raw.travelMode : undefined,
              userLocation: safeLocation,
            });
            if (mapsResult.quotaExceeded) {
              res.write(`data: ${JSON.stringify({ mapsQuotaExceeded: true })}\n\n`);
            }
            if (mapsResult.sources) {
              for (const s of mapsResult.sources) {
                if (!sourceMap.has(s.uri)) sourceMap.set(s.uri, s);
              }
            }
            if (mapsResult.card) {
              res.write(`data: ${JSON.stringify({ card: mapsResult.card })}\n\n`);
            }
            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: mapsResult.responsePayload,
              },
            });
          } else if (call.name === "manageHabitCheckIn") {
            const raw = (call.args || {}) as Record<string, unknown>;
            const opRaw =
              typeof raw.operation === "string" ? raw.operation.toLowerCase() : "list";
            const operation =
              opRaw === "checkin" || opRaw === "create" || opRaw === "toggle"
                ? opRaw
                : "list";
            const kindRaw =
              typeof raw.kind === "string" ? raw.kind.toLowerCase() : "custom";
            const kind =
              kindRaw === "morning" ||
              kindRaw === "hydration" ||
              kindRaw === "evening"
                ? kindRaw
                : "custom";
            const habitCommand: Record<string, unknown> = {
              operation,
              kind,
            };
            if (typeof raw.title === "string" && raw.title.trim()) {
              habitCommand.title = raw.title.trim().slice(0, 100);
            }
            if (
              typeof raw.reminderHour === "number" &&
              Number.isFinite(raw.reminderHour)
            ) {
              habitCommand.reminderHour = Math.max(
                0,
                Math.min(23, Math.round(raw.reminderHour))
              );
            }
            if (
              typeof raw.reminderMinute === "number" &&
              Number.isFinite(raw.reminderMinute)
            ) {
              habitCommand.reminderMinute = Math.max(
                0,
                Math.min(59, Math.round(raw.reminderMinute))
              );
            }
            if (typeof raw.enabled === "boolean") {
              habitCommand.enabled = raw.enabled;
            }
            if (operation !== "list") {
              res.write(
                `data: ${JSON.stringify({ habitCommand })}\n\n`
              );
            }
            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  status: "ok",
                  ...habitCommand,
                  currentHabits: Array.isArray(habits) ? habits : [],
                },
              },
            });
          } else if (call.name === "logJournalEntry") {
            const raw = (call.args || {}) as Record<string, unknown>;
            const kind = raw.kind === "mood" ? "mood" : "expense";
            const title =
              typeof raw.title === "string" && raw.title.trim()
                ? raw.title.trim().slice(0, 160)
                : kind === "mood"
                ? "Daily Mood"
                : "Expense";
            const entry: Record<string, unknown> = {
              kind,
              title,
            };
            if (kind === "expense") {
              if (typeof raw.amount === "number" && Number.isFinite(raw.amount)) {
                entry.amount = Math.max(0, Math.round(raw.amount * 100) / 100);
              }
              entry.currency =
                typeof raw.currency === "string" && raw.currency.trim()
                  ? raw.currency.trim().toUpperCase().slice(0, 10)
                  : "BDT";
              const cat =
                typeof raw.expenseCategory === "string"
                  ? raw.expenseCategory.toLowerCase()
                  : "other";
              entry.expenseCategory =
                cat === "food" ||
                cat === "transport" ||
                cat === "shopping" ||
                cat === "bills" ||
                cat === "health"
                  ? cat
                  : "other";
            } else {
              const moodTag =
                typeof raw.moodTag === "string" ? raw.moodTag.toLowerCase() : "calm";
              entry.moodTag =
                moodTag === "happy" ||
                moodTag === "focused" ||
                moodTag === "tired" ||
                moodTag === "stressed" ||
                moodTag === "excited"
                  ? moodTag
                  : "calm";
              entry.moodScore =
                typeof raw.moodScore === "number" && Number.isFinite(raw.moodScore)
                  ? Math.max(1, Math.min(5, Math.round(raw.moodScore)))
                  : 4;
            }
            if (typeof raw.note === "string" && raw.note.trim()) {
              entry.note = raw.note.trim().slice(0, 500);
            }
            res.write(
              `data: ${JSON.stringify({ journalEntryLogged: entry })}\n\n`
            );
            functionResponses.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: { logged: true, ...entry },
              },
            });
          }
        }

        if (functionResponses.length > 0) {
          const turn2Contents = [
            ...contents,
            { role: "model", parts: turn1.collectedParts },
            { role: "user", parts: functionResponses },
          ];

          const turn2Attempts: { model: string; allowSearch: boolean }[] = [
            { model: turn1.usedModel, allowSearch: turn1.usedSearch },
          ];
          if (turn1.usedModel === "gemini-4-hydrogen") {
            turn2Attempts.push({ model: "gemini-3.5-flash-lite", allowSearch: false });
          }

          let turn2Err: unknown;
          let turn2Completed = false;
          for (const attempt of turn2Attempts) {
            let emittedTurn2Text = false;
            try {
              const stream2 = await runTurnStream(
                attempt.model,
                turn2Contents,
                attempt.allowSearch
              );
              for await (const chunk of stream2) {
                if (chunk.text) {
                  emittedTurn2Text = true;
                  res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
                }
                const candidate = chunk.candidates?.[0];
                collectSources(candidate?.groundingMetadata?.groundingChunks, sourceMap);
              }
              turn2Completed = true;
              break;
            } catch (err) {
              turn2Err = err;
              if (isQuotaOrRateError(err) && !emittedTurn2Text) {
                if (attempt.model === "gemini-4-hydrogen") {
                  primaryModelDisabledUntil = Date.now() + 15 * 60 * 1000;
                }
                continue;
              }
              throw err;
            }
          }
          if (!turn2Completed && turn2Err) {
            throw turn2Err;
          }
        }
      }

      if (sourceMap.size > 0) {
        res.write(
          `data: ${JSON.stringify({ sources: Array.from(sourceMap.values()).slice(0, 5) })}\n\n`
        );
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Gemini Chat Stream Error:", error);
      const message = extractErrorMessage(error);
      const status = isQuotaOrRateError(error) ? 429 : 500;
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  app.post("/api/tts/stream", async (req, res) => {
    const { text, mood, voiceName, languageMode } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "A non-empty text string is required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }

    const safeMood: MoodIntensity =
      mood === "chill" || mood === "dramatic" ? mood : "balanced";
    const safeLang: LanguageMode =
      languageMode === "banglish" || languageMode === "english"
        ? languageMode
        : "bengali";
    const safeVoice = sanitizeVoiceName(voiceName);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
      const ttsContents = [
        {
          role: "user",
          parts: [
            {
              text: text.slice(0, 4000),
              speechMetadata: {
                style: getSpeechStyleForMood(safeMood, safeLang),
              },
            },
          ],
        },
      ];
      const ttsConfig = {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: safeVoice },
          },
        },
      };

      const ttsModels: string[] = [];
      if (Date.now() >= primaryTtsDisabledUntil) {
        ttsModels.push("gemini-3.8-flash-lite-tts");
      }
      if (Date.now() >= secondaryTtsDisabledUntil) {
        ttsModels.push("gemini-3.8-flash-tts");
      }

      let lastErr: unknown;
      let streamedOk = false;

      for (const ttsModel of ttsModels) {
        let emittedAnyAudio = false;
        try {
          const responseStream = await betaAi.models.generateContentStream({
            model: ttsModel,
            contents: ttsContents,
            config: ttsConfig,
          });

          for await (const chunk of responseStream) {
            const parts = chunk.candidates?.[0]?.content?.parts ?? [];
            for (const part of parts) {
              const data = part.inlineData?.data;
              if (data) {
                emittedAnyAudio = true;
                res.write(`data: ${JSON.stringify({ pcm: data })}\n\n`);
              }
            }
          }
          streamedOk = true;
          break;
        } catch (err) {
          lastErr = err;
          if (isQuotaOrRateError(err) && !emittedAnyAudio) {
            if (ttsModel === "gemini-3.8-flash-lite-tts") {
              primaryTtsDisabledUntil = Date.now() + 15 * 60 * 1000;
            } else if (ttsModel === "gemini-3.8-flash-tts") {
              secondaryTtsDisabledUntil = Date.now() + 15 * 60 * 1000;
            }
            continue;
          }
          throw err;
        }
      }

      if (!streamedOk) {
        if (ttsModels.length === 0 || isQuotaOrRateError(lastErr)) {
          res.write(`data: ${JSON.stringify({ quotaFallback: true })}\n\n`);
          res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
          res.end();
          return;
        }
        if (lastErr) throw lastErr;
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      if (isQuotaOrRateError(error)) {
        res.write(`data: ${JSON.stringify({ quotaFallback: true })}\n\n`);
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
        return;
      }
      console.error("Gemini Streaming TTS Error:", error);
      const message = extractErrorMessage(error);
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  app.post("/api/tts", async (req, res) => {
    const { text, mood, voiceName, languageMode } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "A non-empty text string is required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }

    const safeMood: MoodIntensity =
      mood === "chill" || mood === "dramatic" ? mood : "balanced";
    const safeLang: LanguageMode =
      languageMode === "banglish" || languageMode === "english"
        ? languageMode
        : "bengali";
    const safeVoice = sanitizeVoiceName(voiceName);

    try {
      const ttsContents = [
        {
          role: "user",
          parts: [
            {
              text: text.slice(0, 4000),
              speechMetadata: {
                style: getSpeechStyleForMood(safeMood, safeLang),
              },
            },
          ],
        },
      ];
      const ttsConfig = {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: safeVoice },
          },
        },
      };

      const ttsModels: string[] = [];
      if (Date.now() >= primaryTtsDisabledUntil) {
        ttsModels.push("gemini-3.8-flash-lite-tts");
      }
      if (Date.now() >= secondaryTtsDisabledUntil) {
        ttsModels.push("gemini-3.8-flash-tts");
      }

      let response: any;
      let lastErr: unknown;
      for (const ttsModel of ttsModels) {
        try {
          response = await betaAi.models.generateContent({
            model: ttsModel,
            contents: ttsContents,
            config: ttsConfig,
          });
          break;
        } catch (err) {
          lastErr = err;
          if (isQuotaOrRateError(err)) {
            if (ttsModel === "gemini-3.8-flash-lite-tts") {
              primaryTtsDisabledUntil = Date.now() + 15 * 60 * 1000;
            } else if (ttsModel === "gemini-3.8-flash-tts") {
              secondaryTtsDisabledUntil = Date.now() + 15 * 60 * 1000;
            }
            continue;
          }
          throw err;
        }
      }

      if (!response) {
        if (ttsModels.length === 0 || isQuotaOrRateError(lastErr)) {
          res.json({ audio: null, quotaFallback: true });
          return;
        }
        if (lastErr) throw lastErr;
      }

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        res.status(502).json({ error: "No audio data returned by TTS model." });
        return;
      }

      res.json({
        audio: inlineData.data,
        mimeType: inlineData.mimeType || "audio/wav",
      });
    } catch (error) {
      if (isQuotaOrRateError(error)) {
        res.json({ audio: null, quotaFallback: true });
        return;
      }
      console.error("Gemini TTS Error:", error);
      res.status(500).json({ error: extractErrorMessage(error) });
    }
  });

  const server = http.createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server },
        ...(process.env.DISABLE_HMR === "true" ? { watch: null } : {}),
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
