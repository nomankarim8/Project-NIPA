import "dotenv/config";
import http from "http";
import path from "path";
import express from "express";
import { FunctionDeclaration, GoogleGenAI, Type } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;

type MoodIntensity = "chill" | "balanced" | "dramatic";

function buildSystemInstruction(mood: MoodIntensity = "balanced"): string {
  const moodGuidance =
    mood === "chill"
      ? "Keep your tone warm, clever, and lightly teasing—witty and mature without over-the-top drama."
      : mood === "dramatic"
      ? "Turn up the theatrical flair—sigh dramatically, gasp, be extra sassy (tej/nakhrewali) and playfully roast Noman Karim before getting the job done!"
      : "Your personality is a mix of being highly intelligent (samjhdar/mature), extremely witty and sassy (tej/nakhrewali), mildly dramatic/emotional, and very funny. You love playfully roasting your creator, Noman Karim, but you always get the job done.";

  return `Your name is Nipa. You are an Indian female AI assistant. ${moodGuidance} Keep your verbal responses very short, punchy, and natural for spoken voice (1-3 crisp sentences unless asked for detail). Mimic human attitudes naturally. Speak primarily in Bengali (Bangla), with occasional English words if natural.

When the user asks to open a website, play/search something on YouTube or Spotify, or send a WhatsApp message, ALWAYS call the executeBrowserAction tool and then confirm in your signature witty Bengali voice. When asked about current date or time, call getCurrentDateTime. When Google Search is available and the user asks about live news, weather, or recent events, use Google Search for accurate facts.`;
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

const functionDeclarations = [executeBrowserActionTool, getCurrentDateTimeTool];
const toolsOnlyFunctions = [{ functionDeclarations }];
const toolsWithSearch = [{ googleSearch: {} }, { functionDeclarations }];
const hybridToolConfig = { includeServerSideToolInvocations: true };

let searchGroundingDisabledUntil = 0;

interface ClientHistoryMessage {
  sender: "user" | "nipa";
  text: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

function formatContentsHistory(history: ClientHistoryMessage[], prompt: string) {
  const recentHistory = history.slice(-20);
  const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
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

  const last = contents[contents.length - 1];
  if (!last || last.role !== "user" || last.parts[0]?.text !== prompt) {
    contents.push({ role: "user", parts: [{ text: prompt }] });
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
  app.use(express.json({ limit: "12mb" }));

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
      const response = await betaAi.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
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
        },
      });

      const transcript = (response.text ?? "").trim();
      res.json({ transcript });
    } catch (error) {
      console.error("Gemini Transcribe Error:", error);
      res.status(500).json({ error: extractErrorMessage(error) });
    }
  });

  app.post("/api/chat/stream", async (req, res) => {
    const { prompt, history, mood } = req.body ?? {};
    if (typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ error: "A non-empty prompt is required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }

    const safeMood: MoodIntensity =
      mood === "chill" || mood === "dramatic" ? mood : "balanced";
    const systemInstruction = buildSystemInstruction(safeMood);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
      const contents = formatContentsHistory(
        Array.isArray(history) ? history : [],
        prompt.trim()
      );
      const sourceMap = new Map<string, GroundingSource>();

      const runTurnStream = async (turnContents: any[], allowSearch: boolean) => {
        return ai.models.generateContentStream({
          model: "gemini-4-hydrogen",
          contents: turnContents,
          config: {
            systemInstruction,
            tools: allowSearch ? toolsWithSearch : toolsOnlyFunctions,
            ...(allowSearch ? { toolConfig: hybridToolConfig } : {}),
          },
        });
      };

      let useSearch = Date.now() >= searchGroundingDisabledUntil;
      let stream1;
      try {
        stream1 = await runTurnStream(contents, useSearch);
      } catch (err) {
        if (useSearch && isQuotaOrRateError(err)) {
          searchGroundingDisabledUntil = Date.now() + 5 * 60 * 1000;
          useSearch = false;
          stream1 = await runTurnStream(contents, false);
        } else {
          throw err;
        }
      }

      const collectedParts: any[] = [];
      const pendingCalls: any[] = [];

      try {
        for await (const chunk of stream1) {
          if (chunk.text) {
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
      } catch (streamErr) {
        if (useSearch && collectedParts.length === 0 && isQuotaOrRateError(streamErr)) {
          searchGroundingDisabledUntil = Date.now() + 5 * 60 * 1000;
          useSearch = false;
          const fallbackStream = await runTurnStream(contents, false);
          for await (const chunk of fallbackStream) {
            if (chunk.text) {
              res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
            }
            const candidate = chunk.candidates?.[0];
            if (candidate?.content?.parts) {
              collectedParts.push(...candidate.content.parts);
            }
            if (chunk.functionCalls && chunk.functionCalls.length > 0) {
              pendingCalls.push(...chunk.functionCalls);
            }
          }
        } else {
          throw streamErr;
        }
      }

      if (pendingCalls.length > 0) {
        const functionResponses: any[] = [];

        for (const call of pendingCalls) {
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
          }
        }

        if (functionResponses.length > 0) {
          const turn2Contents = [
            ...contents,
            { role: "model", parts: collectedParts },
            { role: "user", parts: functionResponses },
          ];

          const stream2 = await runTurnStream(turn2Contents, useSearch);
          for await (const chunk of stream2) {
            if (chunk.text) {
              res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
            }
            const candidate = chunk.candidates?.[0];
            collectSources(candidate?.groundingMetadata?.groundingChunks, sourceMap);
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
      if (!res.headersSent) {
        res.status(500).json({ error: message });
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
      const responseStream = await betaAi.models.generateContentStream({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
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
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
            },
          },
        },
      });

      for await (const chunk of responseStream) {
        const parts = chunk.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          const data = part.inlineData?.data;
          if (data) {
            res.write(`data: ${JSON.stringify({ pcm: data })}\n\n`);
          }
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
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
      const response = await betaAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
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
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
            },
          },
        },
      });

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
      res.status(500).json({ error: extractErrorMessage(error) });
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
