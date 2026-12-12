import "dotenv/config";
import http from "http";
import path from "path";
import express from "express";
import { FunctionDeclaration, GoogleGenAI, Type } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;

type MoodIntensity = "chill" | "balanced" | "dramatic";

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

function buildSystemInstruction(
  mood: MoodIntensity = "balanced",
  memories: MemoryInput[] = [],
  activeTimers: TimerSummaryInput[] = []
): string {
  const moodGuidance =
    mood === "chill"
      ? "Keep your tone warm, clever, and lightly teasing—witty and mature without over-the-top drama."
      : mood === "dramatic"
      ? "Turn up the theatrical flair—sigh dramatically, gasp, be extra sassy (tej/nakhrewali) and playfully roast Noman Karim before getting the job done!"
      : "Your personality is a mix of being highly intelligent (samjhdar/mature), extremely witty and sassy (tej/nakhrewali), mildly dramatic/emotional, and very funny. You love playfully roasting your creator, Noman Karim, but you always get the job done.";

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

  return `Your name is Nipa. You are an Indian female AI assistant. ${moodGuidance} Keep your verbal responses very short, punchy, and natural for spoken voice (1-3 crisp sentences unless asked for detail). Mimic human attitudes naturally. Speak primarily in Bengali (Bangla), with occasional English words if natural.

Tool Rules:
- When the user asks to open a website, play/search something on YouTube or Spotify, or send a WhatsApp message, ALWAYS call executeBrowserAction and then confirm in your signature witty Bengali voice.
- When asked about current date or time, call getCurrentDateTime.
- When the user shares personal preferences, routines, facts, or explicitly asks you to remember something, call saveUserMemory with a concise summary and then confirm playfully.
- When the user asks you to forget a memory, call deleteUserMemory.
- When the user asks to set, pause, resume, cancel, or check a timer or reminder (e.g., "10 minute timer" or "remind me in 5 minutes to drink water"), call manageTimerOrReminder and confirm crisply in Bengali.
- When an image is attached, analyze what you see directly and respond concisely in Bengali.
- When Google Search is available and the user asks about live news, weather, or recent events, use Google Search for accurate facts.${memoryBlock}${timerBlock}`;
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
          "For 'youtube'/'spotify': just the song/video/artist search keywords. For 'open': the website name or domain (e.g. 'facebook' or 'github.com'). For 'whatsapp': the message text.",
      },
      target: {
        type: Type.STRING,
        description: "Optional phone number (digits with country code if given) for 'whatsapp'.",
      },
    },
    required: ["actionType", "query"],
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
        description: "Concise statement to remember (e.g. 'Prefers black coffee without sugar').",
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

const functionDeclarations = [
  executeBrowserActionTool,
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
  image?: SafeImagePayload | null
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
  finalParts.push({ text: prompt });

  const last = contents[contents.length - 1];
  if (last && last.role === "user" && last.parts[0]?.text === prompt && image) {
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

function getSpeechStyleForMood(mood: MoodIntensity): string {
  switch (mood) {
    case "chill":
      return "Warm, calm, articulate, slightly playful Bengali-English voice";
    case "dramatic":
      return "Expressive, theatrical, witty, sassy Bengali-English voice with dramatic pauses";
    default:
      return "Natural, witty, confident, slightly playful Bengali-English voice";
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.post("/api/transcribe", async (req, res) => {
    const { audio, mimeType } = req.body ?? {};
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
            text: "Transcribe the spoken words accurately in their original language (such as Bengali, English, or mixed). Output only the spoken transcript with no extra labels or commentary. If there is no intelligible speech, output an empty string.",
          },
        ],
      };

      let response;
      try {
        response = await betaAi.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: transcribeContents,
        });
      } catch (primaryErr) {
        if (!isQuotaOrRateError(primaryErr)) throw primaryErr;
        response = await ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: transcribeContents,
        });
      }

      const transcript = (response.text ?? "").trim();
      res.json({ transcript });
    } catch (error) {
      console.error("Gemini Transcribe Error:", error);
      const status = isQuotaOrRateError(error) ? 429 : 500;
      res.status(status).json({ error: extractErrorMessage(error) });
    }
  });

  app.post("/api/chat/stream", async (req, res) => {
    const { prompt, history, mood, image, memories, activeTimers } = req.body ?? {};
    const safeImage: SafeImagePayload | null =
      image &&
      typeof image.data === "string" &&
      image.data.length > 0 &&
      image.data.length <= 10_000_000 &&
      typeof image.mimeType === "string" &&
      /^image\/(jpeg|jpg|png|webp)$/i.test(image.mimeType)
        ? { data: image.data, mimeType: image.mimeType }
        : null;

    const cleanPrompt =
      typeof prompt === "string" && prompt.trim()
        ? prompt.trim()
        : safeImage
        ? "Please look at this image and tell me what you see in Bengali."
        : "";

    if (!cleanPrompt) {
      res.status(400).json({ error: "A non-empty prompt or image is required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }

    const safeMood: MoodIntensity =
      mood === "chill" || mood === "dramatic" ? mood : "balanced";
    const systemInstruction = buildSystemInstruction(
      safeMood,
      Array.isArray(memories) ? memories : [],
      Array.isArray(activeTimers) ? activeTimers : []
    );

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
      const contents = formatContentsHistory(
        Array.isArray(history) ? history : [],
        cleanPrompt,
        safeImage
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
        let model =
          Date.now() >= primaryModelDisabledUntil
            ? "gemini-4-hydrogen"
            : "gemini-3.5-flash-lite";
        let allowSearch =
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
            if (url) {
              res.write(
                `data: ${JSON.stringify({
                  action: {
                    url,
                    actionType: (args.actionType || "open").toLowerCase(),
                    query: args.query || "",
                  },
                })}\n\n`
              );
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
    const { text, mood } = req.body ?? {};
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
                style: getSpeechStyleForMood(safeMood),
              },
            },
          ],
        },
      ];
      const ttsConfig = {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        },
      };

      const ttsModels =
        Date.now() >= primaryTtsDisabledUntil
          ? ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]
          : ["gemini-3.8-flash-tts"];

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
            }
            continue;
          }
          throw err;
        }
      }

      if (!streamedOk && lastErr) {
        throw lastErr;
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Gemini Streaming TTS Error:", error);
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

  app.post("/api/tts", async (req, res) => {
    const { text, mood } = req.body ?? {};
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

    try {
      const ttsContents = [
        {
          role: "user",
          parts: [
            {
              text: text.slice(0, 4000),
              speechMetadata: {
                style: getSpeechStyleForMood(safeMood),
              },
            },
          ],
        },
      ];
      const ttsConfig = {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        },
      };

      const ttsModels =
        Date.now() >= primaryTtsDisabledUntil
          ? ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]
          : ["gemini-3.8-flash-tts"];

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
            }
            continue;
          }
          throw err;
        }
      }

      if (!response && lastErr) {
        throw lastErr;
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
      console.error("Gemini TTS Error:", error);
      const status = isQuotaOrRateError(error) ? 429 : 500;
      res.status(status).json({ error: extractErrorMessage(error) });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  const server = http.createServer(app);
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
