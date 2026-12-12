import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic,
  MicOff,
  Loader2,
  Volume2,
  VolumeX,
  Keyboard,
  Send,
  MessageSquareText,
  Settings,
  ExternalLink,
  Camera,
  ImagePlus,
  X,
  Sun,
  Timer,
  LogIn,
  LogOut,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider } from "./firebase";
import {
  clearUserMessages,
  deleteUserMemoryDoc,
  ensureUserProfile,
  saveUserMemory,
  saveUserMessage,
  subscribeUserMemories,
  subscribeUserMessages,
} from "./services/firebaseService";
import {
  streamNipaResponse,
  streamNipaSpeech,
  getNipaAudio,
  transcribeAudio,
  resetNipaSession,
} from "./services/geminiService";
import { VoiceCaptureSession, type AudioMetrics } from "./services/voiceService";
import Visualizer from "./components/Visualizer";
import PermissionModal from "./components/PermissionModal";
import ChatDrawer from "./components/ChatDrawer";
import SettingsModal from "./components/SettingsModal";
import CameraModal from "./components/CameraModal";
import TimerHud from "./components/TimerHud";
import {
  StreamingPcmPlayer,
  getPlaybackAudioMetrics,
  playPCM,
  playSoundEffect,
  stopCurrentAudio,
} from "./utils/audioUtils";
import { processImageFile } from "./utils/imageUtils";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppState,
  type AttachedImage,
  type ChatMessage,
  type GroundingSource,
  type HudTimer,
  type MemoryCategory,
  type MemoryItem,
  type TimerCommand,
} from "./types";

const EMPTY_METRICS: AudioMetrics = {
  level: 0,
  bands: new Array<number>(16).fill(0),
};

export default function App() {
  const [appState, setAppState] = useState<AppState>("idle");
  const appStateRef = useRef<AppState>("idle");
  useEffect(() => {
    appStateRef.current = appState;
  }, [appState]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const userRef = useRef<User | null>(null);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("nipa_chat_history");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Ignore parse failure
      }
    }
    return [];
  });
  const [cloudMessages, setCloudMessages] = useState<ChatMessage[]>([]);
  const messages = user ? cloudMessages : localMessages;
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    localStorage.setItem("nipa_chat_history", JSON.stringify(localMessages));
  }, [localMessages]);

  const [localMemories, setLocalMemories] = useState<MemoryItem[]>(() => {
    const saved = localStorage.getItem("nipa_memories");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Ignore parse failure
      }
    }
    return [];
  });
  const [cloudMemories, setCloudMemories] = useState<MemoryItem[]>([]);
  const memories = user ? cloudMemories : localMemories;
  const memoriesRef = useRef(memories);
  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);
  useEffect(() => {
    localStorage.setItem("nipa_memories", JSON.stringify(localMemories));
  }, [localMemories]);

  const [timers, setTimers] = useState<HudTimer[]>(() => {
    const saved = localStorage.getItem("nipa_timers");
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as HudTimer[];
        const now = Date.now();
        return parsed.map((t) => {
          if (t.status === "running" && t.targetEndMs) {
            const left = Math.max(0, t.targetEndMs - now);
            return left <= 0
              ? { ...t, remainingMs: 0, status: "ringing" as const }
              : { ...t, remainingMs: left };
          }
          return t;
        });
      } catch {
        // Ignore parse failure
      }
    }
    return [];
  });
  const timersRef = useRef(timers);
  useEffect(() => {
    timersRef.current = timers;
    localStorage.setItem("nipa_timers", JSON.stringify(timers));
  }, [timers]);

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem("nipa_settings");
    if (saved) {
      try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      } catch {
        // Use defaults
      }
    }
    return DEFAULT_SETTINGS;
  });
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
    localStorage.setItem("nipa_settings", JSON.stringify(settings));
  }, [settings]);

  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
    if (isMuted) {
      stopCurrentAudio();
    }
  }, [isMuted]);

  const [showTextInput, setShowTextInput] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [pendingImage, setPendingImage] = useState<AttachedImage | null>(null);
  const pendingImageRef = useRef<AttachedImage | null>(null);
  useEffect(() => {
    pendingImageRef.current = pendingImage;
  }, [pendingImage]);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [liveCaption, setLiveCaption] = useState<{
    userText: string;
    nipaText: string;
    imageThumb?: string;
    sources: GroundingSource[];
    visible: boolean;
  }>({
    userText: "",
    nipaText: "",
    sources: [],
    visible: false,
  });

  const voiceCaptureRef = useRef<VoiceCaptureSession | null>(null);
  const turnAbortRef = useRef<AbortController | null>(null);
  const captionTimerRef = useRef<number | null>(null);
  const spaceHeldRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Firebase Auth listener & real-time cloud sync
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setCloudMessages([]);
      setCloudMemories([]);
      return;
    }

    let unsubMsgs: (() => void) | undefined;
    let unsubMems: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        await ensureUserProfile(user);
        if (cancelled) return;
        unsubMsgs = subscribeUserMessages(
          user.uid,
          (items) => setCloudMessages(items),
          () => setErrorMessage("Could not sync conversation history from cloud.")
        );
        unsubMems = subscribeUserMemories(
          user.uid,
          (items) => setCloudMemories(items),
          () => setErrorMessage("Could not sync Memory Vault from cloud.")
        );
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to initialize cloud sync."
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubMsgs?.();
      unsubMems?.();
    };
  }, [authReady, user]);

  // Live countdown ticker (only runs while at least one timer is active)
  const hasRunningTimers = timers.some((t) => t.status === "running");
  useEffect(() => {
    if (!hasRunningTimers) return;
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      let completedAny = false;
      setTimers((prev) =>
        prev.map((t) => {
          if (t.status !== "running" || !t.targetEndMs) return t;
          const remaining = Math.max(0, t.targetEndMs - now);
          if (remaining <= 0) {
            completedAny = true;
            return { ...t, remainingMs: 0, targetEndMs: null, status: "ringing" };
          }
          return { ...t, remainingMs: remaining };
        })
      );
      if (completedAny) {
        playSoundEffect("alarm", settingsRef.current.soundEffects);
      }
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [hasRunningTimers]);

  const clearCaptionTimer = () => {
    if (captionTimerRef.current !== null) {
      window.clearTimeout(captionTimerRef.current);
      captionTimerRef.current = null;
    }
  };

  const scheduleCaptionFade = useCallback(() => {
    clearCaptionTimer();
    captionTimerRef.current = window.setTimeout(() => {
      setLiveCaption((prev) => ({ ...prev, visible: false }));
    }, 6500);
  }, []);

  const openSafeUrl = (url?: string) => {
    if (url && /^https:\/\//i.test(url)) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const getAudioMetrics = useCallback((): AudioMetrics => {
    if (appStateRef.current === "listening" && voiceCaptureRef.current) {
      return voiceCaptureRef.current.getAudioMetrics();
    }
    if (appStateRef.current === "speaking") {
      return getPlaybackAudioMetrics();
    }
    return EMPTY_METRICS;
  }, []);

  const cancelOngoingTurn = useCallback(() => {
    if (turnAbortRef.current) {
      turnAbortRef.current.abort();
      turnAbortRef.current = null;
    }
    stopCurrentAudio();
  }, []);

  const persistMessage = useCallback(async (msg: ChatMessage) => {
    const activeUser = userRef.current;
    if (activeUser) {
      try {
        await saveUserMessage(activeUser.uid, msg);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to save message to cloud."
        );
      }
    } else {
      setLocalMessages((prev) => [...prev, msg]);
    }
  }, []);

  const handleAddMemory = useCallback(
    async (content: string, category: MemoryCategory) => {
      const clean = content.trim();
      if (clean.length < 2) return;
      const activeUser = userRef.current;
      if (activeUser) {
        try {
          await saveUserMemory(activeUser.uid, clean, category);
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to save memory."
          );
        }
      } else {
        const now = Date.now();
        setLocalMemories((prev) => [
          {
            id: `mem_${now}_${Math.random().toString(36).slice(2, 6)}`,
            content: clean,
            category,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
      }
    },
    []
  );

  const handleDeleteMemory = useCallback(async (id: string) => {
    const activeUser = userRef.current;
    if (activeUser) {
      try {
        await deleteUserMemoryDoc(activeUser.uid, id);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to delete memory."
        );
      }
    } else {
      setLocalMemories((prev) => prev.filter((m) => m.id !== id));
    }
  }, []);

  const handleDeleteMemoryByKeyword = useCallback(
    (keyword: string) => {
      const lower = keyword.toLowerCase();
      const matches = memoriesRef.current.filter((m) =>
        m.content.toLowerCase().includes(lower)
      );
      for (const m of matches) {
        handleDeleteMemory(m.id);
      }
    },
    [handleDeleteMemory]
  );

  const handleTimerCommand = useCallback((cmd: TimerCommand) => {
    if (cmd.operation === "set" && cmd.durationSeconds && cmd.durationSeconds > 0) {
      const totalMs = cmd.durationSeconds * 1000;
      const now = Date.now();
      const newTimer: HudTimer = {
        id: `tmr_${now}_${Math.random().toString(36).slice(2, 6)}`,
        label: cmd.label || (cmd.kind === "reminder" ? "Reminder" : "Timer"),
        kind: cmd.kind === "reminder" ? "reminder" : "timer",
        totalMs,
        remainingMs: totalMs,
        targetEndMs: now + totalMs,
        status: "running",
        createdAt: now,
      };
      setTimers((prev) => [newTimer, ...prev].slice(0, 6));
      playSoundEffect("ready", settingsRef.current.soundEffects);
      return;
    }

    const keyword = (cmd.query || cmd.label || "").toLowerCase();
    const matchesLabel = (t: HudTimer) =>
      !keyword || t.label.toLowerCase().includes(keyword);

    if (cmd.operation === "pause") {
      const now = Date.now();
      setTimers((prev) =>
        prev.map((t) =>
          t.status === "running" && matchesLabel(t)
            ? {
                ...t,
                remainingMs: t.targetEndMs ? Math.max(0, t.targetEndMs - now) : t.remainingMs,
                targetEndMs: null,
                status: "paused",
              }
            : t
        )
      );
    } else if (cmd.operation === "resume") {
      const now = Date.now();
      setTimers((prev) =>
        prev.map((t) =>
          t.status === "paused" && matchesLabel(t)
            ? { ...t, targetEndMs: now + t.remainingMs, status: "running" }
            : t
        )
      );
    } else if (cmd.operation === "cancel") {
      setTimers((prev) => prev.filter((t) => !matchesLabel(t)));
    }
  }, []);

  const toggleTimerPause = useCallback((id: string) => {
    const now = Date.now();
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (t.status === "running") {
          return {
            ...t,
            remainingMs: t.targetEndMs ? Math.max(0, t.targetEndMs - now) : t.remainingMs,
            targetEndMs: null,
            status: "paused",
          };
        }
        if (t.status === "paused") {
          return {
            ...t,
            targetEndMs: now + t.remainingMs,
            status: "running",
          };
        }
        return t;
      })
    );
  }, []);

  const dismissOrRemoveTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleUserPrompt = useCallback(
    async (rawPrompt: string, explicitImage?: AttachedImage | null) => {
      const attached = explicitImage ?? pendingImageRef.current;
      const trimmed =
        rawPrompt.trim() ||
        (attached ? "এটা কী? একটু দেখে বলো।" : "");

      if (!trimmed && !attached) {
        setAppState("idle");
        return;
      }

      if (attached && !explicitImage) {
        setPendingImage(null);
      }

      clearCaptionTimer();
      setErrorMessage(null);

      const userMessage: ChatMessage = {
        id: `${String(Date.now()).padStart(14, "0")}_u_${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        sender: "user",
        text: trimmed,
        timestamp: Date.now(),
        imageThumb: attached?.thumbUrl,
      };
      const updatedHistory = [...messagesRef.current, userMessage];
      await persistMessage(userMessage);

      setLiveCaption({
        userText: trimmed,
        nipaText: "",
        imageThumb: attached?.thumbUrl,
        sources: [],
        visible: true,
      });
      setAppState("processing");

      const abortController = new AbortController();
      turnAbortRef.current = abortController;
      const currentMood = settingsRef.current.mood;

      let player: StreamingPcmPlayer | null = null;
      if (!isMutedRef.current) {
        player = new StreamingPcmPlayer();
        await player.ensureResumed();
      }

      let sentenceBuffer = "";
      let ttsChain: Promise<void> = Promise.resolve();
      let startedSpeaking = false;
      let queuedSentences = 0;

      const enqueueSentenceSpeech = (sentenceText: string) => {
        const clean = sentenceText.trim();
        if (!clean || isMutedRef.current || !player || abortController.signal.aborted) {
          return;
        }
        queuedSentences++;
        ttsChain = ttsChain.then(async () => {
          if (isMutedRef.current || abortController.signal.aborted || !player) return;
          try {
            const streamed = await streamNipaSpeech({
              text: clean,
              mood: currentMood,
              signal: abortController.signal,
              onPcmChunk: (base64Pcm) => {
                if (isMutedRef.current || abortController.signal.aborted) return;
                if (!startedSpeaking) {
                  startedSpeaking = true;
                  setAppState("speaking");
                }
                player?.enqueueBase64Pcm(base64Pcm);
              },
            });

            if (!streamed && !isMutedRef.current && !abortController.signal.aborted) {
              const fallbackWav = await getNipaAudio(clean, currentMood);
              if (fallbackWav && !isMutedRef.current && !abortController.signal.aborted) {
                startedSpeaking = true;
                setAppState("speaking");
                await playPCM(fallbackWav);
              }
            }
          } catch (ttsErr) {
            if (!abortController.signal.aborted) {
              setErrorMessage(
                ttsErr instanceof Error
                  ? ttsErr.message
                  : "Voice playback failed. Showing text response instead."
              );
            }
          }
        });
      };

      const flushCompleteSentences = (forceAll = false) => {
        if (forceAll) {
          if (sentenceBuffer.trim()) {
            enqueueSentenceSpeech(sentenceBuffer);
            sentenceBuffer = "";
          }
          return;
        }

        if (queuedSentences === 0 && sentenceBuffer.length >= 220) {
          const boundaryRegex = /^([\s\S]{80,}?[.!?।\n]+)\s+([\s\S]*)$/;
          const match = sentenceBuffer.match(boundaryRegex);
          if (match) {
            enqueueSentenceSpeech(match[1]);
            sentenceBuffer = match[2];
          }
        }
      };

      try {
        let openedActionUrl: string | undefined;
        let streamedSources: GroundingSource[] = [];

        const now = Date.now();
        const activeTimersSummary = timersRef.current.map((t) => ({
          label: t.label,
          kind: t.kind,
          status: t.status,
          remainingSeconds:
            t.status === "running" && t.targetEndMs
              ? Math.max(0, Math.round((t.targetEndMs - now) / 1000))
              : Math.round(t.remainingMs / 1000),
        }));

        const result = await streamNipaResponse({
          prompt: trimmed,
          history: updatedHistory,
          mood: currentMood,
          image: attached,
          memories: memoriesRef.current,
          activeTimers: activeTimersSummary,
          signal: abortController.signal,
          onAction: (action) => {
            openedActionUrl = action.url;
            setTimeout(() => {
              openSafeUrl(action.url);
            }, 900);
          },
          onSources: (sources) => {
            streamedSources = sources;
            setLiveCaption((prev) => ({ ...prev, sources }));
          },
          onMemorySaved: (mem) => {
            handleAddMemory(mem.content, mem.category);
          },
          onMemoryDeleted: (keyword) => {
            handleDeleteMemoryByKeyword(keyword);
          },
          onTimerCommand: (cmd) => {
            handleTimerCommand(cmd);
          },
          onChunk: (delta, fullText) => {
            setLiveCaption((prev) => ({
              ...prev,
              nipaText: fullText,
              visible: true,
            }));
            sentenceBuffer += delta;
            flushCompleteSentences(false);
          },
        });

        flushCompleteSentences(true);

        if (queuedSentences === 0 && result.text.trim()) {
          enqueueSentenceSpeech(result.text);
        }

        const nipaMessage: ChatMessage = {
          id: `${String(Date.now()).padStart(14, "0")}_n_${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          sender: "nipa",
          text: result.text,
          timestamp: Date.now(),
          sources: result.sources.length > 0 ? result.sources : streamedSources,
          actionUrl: result.actionUrl || openedActionUrl,
        };
        await persistMessage(nipaMessage);

        setLiveCaption({
          userText: trimmed,
          nipaText: result.text,
          imageThumb: attached?.thumbUrl,
          sources: nipaMessage.sources ?? [],
          visible: true,
        });

        await ttsChain;
        if (player) {
          await player.markFinished();
        }

        if (!abortController.signal.aborted) {
          setAppState("idle");
          scheduleCaptionFade();
        }
      } catch (error) {
        player?.stop();
        if (abortController.signal.aborted) {
          setAppState("idle");
          return;
        }
        console.error("Failed to process turn:", error);
        setErrorMessage(
          error instanceof Error ? error.message : "Something went wrong. Please try again."
        );
        setAppState("idle");
        scheduleCaptionFade();
      } finally {
        if (turnAbortRef.current === abortController) {
          turnAbortRef.current = null;
        }
      }
    },
    [
      handleAddMemory,
      handleDeleteMemoryByKeyword,
      handleTimerCommand,
      persistMessage,
      scheduleCaptionFade,
    ]
  );

  const startSingleVoiceCapture = useCallback(async () => {
    if (appStateRef.current !== "idle") return;

    try {
      clearCaptionTimer();
      setErrorMessage(null);
      setShowTextInput(false);

      const capture = new VoiceCaptureSession({
        silenceTimeoutMs: settingsRef.current.silenceTimeoutMs,
      });
      voiceCaptureRef.current = capture;

      capture.onNoSpeech = () => {
        voiceCaptureRef.current = null;
        setAppState("idle");
      };

      capture.onAudioReady = async (wavBase64) => {
        voiceCaptureRef.current = null;
        playSoundEffect("send", settingsRef.current.soundEffects);
        setAppState("processing");

        try {
          const transcript = await transcribeAudio(wavBase64, "audio/wav");
          if (!transcript && !pendingImageRef.current) {
            setAppState("idle");
            return;
          }
          await handleUserPrompt(transcript);
        } catch (err) {
          console.error("Voice processing error:", err);
          setErrorMessage(
            err instanceof Error ? err.message : "Could not understand audio. Please try again."
          );
          setAppState("idle");
        }
      };

      setAppState("listening");
      playSoundEffect("listen", settingsRef.current.soundEffects);
      await capture.start();
    } catch (e) {
      console.error("Failed to start voice capture", e);
      voiceCaptureRef.current = null;
      setShowPermissionModal(true);
      setAppState("idle");
    }
  }, [handleUserPrompt]);

  const bargeInToListen = useCallback(() => {
    cancelOngoingTurn();
    appStateRef.current = "idle";
    setAppState("idle");
    startSingleVoiceCapture();
  }, [cancelOngoingTurn, startSingleVoiceCapture]);

  const handleVoiceButton = useCallback(() => {
    if (appStateRef.current === "listening") {
      voiceCaptureRef.current?.finish(true);
      voiceCaptureRef.current = null;
      return;
    }

    if (appStateRef.current === "speaking") {
      cancelOngoingTurn();
      setAppState("idle");
      scheduleCaptionFade();
      return;
    }

    if (appStateRef.current === "processing") {
      return;
    }

    startSingleVoiceCapture();
  }, [cancelOngoingTurn, scheduleCaptionFade, startSingleVoiceCapture]);

  const handleOrbClick = useCallback(() => {
    if (appStateRef.current === "idle") {
      startSingleVoiceCapture();
    } else if (appStateRef.current === "listening") {
      voiceCaptureRef.current?.finish(true);
      voiceCaptureRef.current = null;
    } else if (appStateRef.current === "speaking") {
      bargeInToListen();
    }
  }, [bargeInToListen, startSingleVoiceCapture]);

  useEffect(() => {
    const isTypingOrModalOpen = () => {
      if (
        showTextInput ||
        showSettingsModal ||
        showHistoryDrawer ||
        showPermissionModal ||
        showCameraModal
      ) {
        return true;
      }
      const tag = document.activeElement?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON";
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape" && appStateRef.current === "speaking") {
        cancelOngoingTurn();
        setAppState("idle");
        scheduleCaptionFade();
        return;
      }

      if (e.code !== "Space" || e.repeat) return;
      if (isTypingOrModalOpen()) return;

      if (appStateRef.current === "idle") {
        e.preventDefault();
        spaceHeldRef.current = true;
        startSingleVoiceCapture();
      } else if (appStateRef.current === "speaking") {
        e.preventDefault();
        spaceHeldRef.current = true;
        bargeInToListen();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      if (!spaceHeldRef.current) return;
      e.preventDefault();
      spaceHeldRef.current = false;
      if (appStateRef.current === "listening") {
        voiceCaptureRef.current?.finish(true);
        voiceCaptureRef.current = null;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    showTextInput,
    showSettingsModal,
    showHistoryDrawer,
    showPermissionModal,
    showCameraModal,
    startSingleVoiceCapture,
    bargeInToListen,
    cancelOngoingTurn,
    scheduleCaptionFade,
  ]);

  useEffect(() => {
    return () => {
      clearCaptionTimer();
      voiceCaptureRef.current?.cancel();
      cancelOngoingTurn();
    };
  }, [cancelOngoingTurn]);

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!textInput.trim() && !pendingImage) || appState !== "idle") return;

    playSoundEffect("send", settings.soundEffects);
    const prompt = textInput;
    setTextInput("");
    setShowTextInput(false);
    handleUserPrompt(prompt);
  };

  const handleImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const processed = await processImageFile(file);
      setPendingImage(processed);
      playSoundEffect("ready", settings.soundEffects);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not process selected image."
      );
    }
  };

  const handleAuthAction = async () => {
    try {
      setErrorMessage(null);
      if (user) {
        await signOut(auth);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication failed. Please try again."
      );
    }
  };

  const handleClearHistory = async () => {
    if (user) {
      await clearUserMessages(
        user.uid,
        cloudMessages.map((m) => m.id)
      );
    } else {
      setLocalMessages([]);
    }
    setLiveCaption({ userText: "", nipaText: "", sources: [], visible: false });
    resetNipaSession();
  };

  return (
    <div className="h-[100dvh] w-screen bg-[#03070b] text-white flex flex-col items-center justify-between font-sans relative overflow-hidden m-0 p-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageSelected}
        className="hidden"
      />

      {showPermissionModal && (
        <PermissionModal onClose={() => setShowPermissionModal(false)} />
      )}

      <CameraModal
        isOpen={showCameraModal}
        onCapture={(img) => {
          setPendingImage(img);
          playSoundEffect("ready", settings.soundEffects);
        }}
        onUploadFallback={() => fileInputRef.current?.click()}
        onClose={() => setShowCameraModal(false)}
      />

      <ChatDrawer
        isOpen={showHistoryDrawer}
        messages={messages}
        memories={memories}
        isSignedIn={Boolean(user)}
        userDisplayName={user?.displayName || undefined}
        onClose={() => setShowHistoryDrawer(false)}
        onClearHistory={handleClearHistory}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
      />

      <SettingsModal
        isOpen={showSettingsModal}
        settings={settings}
        onUpdate={setSettings}
        onClose={() => setShowSettingsModal(false)}
      />

      <AnimatePresence>
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-md w-[90%] bg-red-950/95 border border-red-500/45 text-red-100 text-xs md:text-sm px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-between gap-3"
          >
            <span className="truncate">{errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-red-300 hover:text-white shrink-0 font-medium"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="absolute top-0 left-0 w-full flex justify-between items-center z-20 shrink-0 px-5 py-4 md:px-10 md:py-5">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-500 via-violet-500 to-pink-500 flex items-center justify-center font-bold text-sm">
            N
          </div>
          <h1 className="text-xl font-semibold tracking-wider text-white/95">Nipa</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAuthAction}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10 text-xs font-medium text-white/85 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            title={user ? `Signed in as ${user.displayName || user.email}` : "Sign in with Google for Cloud Sync"}
          >
            {user ? (
              <>
                <LogOut size={14} className="text-cyan-300" />
                <span className="hidden sm:inline max-w-[100px] truncate">
                  {user.displayName?.split(" ")[0] || "Account"}
                </span>
              </>
            ) : (
              <>
                <LogIn size={14} className="text-cyan-300" />
                <span className="hidden sm:inline">Sign In</span>
              </>
            )}
          </button>

          <button
            onClick={() => setShowHistoryDrawer(true)}
            className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            title="History & Memory Vault"
            aria-label="Open History and Memory Vault"
          >
            <MessageSquareText size={18} className="opacity-80" />
          </button>
          <button
            onClick={() => setShowSettingsModal(true)}
            className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            title="Assistant Settings"
            aria-label="Open Settings"
          >
            <Settings size={18} className="opacity-80" />
          </button>
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            title={isMuted ? "Unmute Voice" : "Mute Voice"}
            aria-label={isMuted ? "Unmute Voice" : "Mute Voice"}
          >
            {isMuted ? (
              <VolumeX size={18} className="text-red-300 opacity-90" />
            ) : (
              <Volume2 size={18} className="opacity-80" />
            )}
          </button>
        </div>
      </header>

      <div className="absolute top-18 left-5 md:left-10 z-20 pointer-events-none">
        <TimerHud
          timers={timers}
          onTogglePause={toggleTimerPause}
          onDismissOrRemove={dismissOrRemoveTimer}
        />
      </div>

      <main className="absolute inset-0 flex flex-row items-center justify-between w-full h-full z-10 overflow-hidden pt-20 pb-40 px-6 md:px-12 pointer-events-none">
        <div className="flex w-[28%] lg:w-[22%] h-full flex-col justify-center z-10">
          <div className="h-6">
            <AnimatePresence>
              {appState === "processing" && (
                <motion.div
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  className="flex items-center gap-2 text-sky-300/90 text-sm md:text-base font-mono tracking-wide"
                >
                  <Loader2 size={16} className="animate-spin shrink-0" />
                  <span>Understanding...</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="absolute inset-0 flex items-center justify-center z-0 pointer-events-auto">
          <Visualizer
            state={appState}
            getAudioMetrics={getAudioMetrics}
            onOrbClick={handleOrbClick}
          />
        </div>

        <div className="flex w-[28%] lg:w-[22%] h-full flex-col justify-center z-10">
          <div className="h-6 flex justify-end">
            <AnimatePresence>
              {appState === "listening" && (
                <motion.div
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  className="flex items-center gap-2 text-violet-300/90 text-sm md:text-base font-mono tracking-wide"
                >
                  <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
                  <span>Listening...</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      <footer className="absolute bottom-0 left-0 w-full flex flex-col items-center justify-end pb-5 md:pb-7 px-4 z-20 shrink-0 gap-2.5 pointer-events-none">
        <AnimatePresence>
          {liveCaption.visible && (liveCaption.userText || liveCaption.nipaText) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto max-w-xl w-full bg-[#070b11]/92 border border-white/12 rounded-2xl px-4 py-3 text-center space-y-1.5 shadow-2xl"
            >
              <div className="flex items-center justify-center gap-3">
                {liveCaption.imageThumb && (
                  <img
                    src={liveCaption.imageThumb}
                    alt="Attached visual"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-lg object-cover border border-white/15 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  {liveCaption.userText && (
                    <p className="text-xs text-violet-200/80 truncate">
                      <span className="font-mono text-violet-300 mr-1.5">You:</span>
                      {liveCaption.userText}
                    </p>
                  )}
                  {liveCaption.nipaText && (
                    <p className="text-sm md:text-[15px] text-white/95 leading-snug line-clamp-3">
                      <span className="font-mono text-cyan-300 mr-1.5">Nipa:</span>
                      {liveCaption.nipaText}
                    </p>
                  )}
                </div>
              </div>
              {liveCaption.sources.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-white/55">
                  {liveCaption.sources.slice(0, 3).map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-300/85 hover:text-cyan-200 underline underline-offset-2 max-w-[160px] truncate"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink size={10} className="shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {pendingImage && appState === "idle" && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="pointer-events-auto flex items-center gap-3 bg-[#0a1017]/95 border border-cyan-400/35 rounded-xl px-3 py-2 shadow-xl max-w-md w-full"
            >
              <img
                src={pendingImage.thumbUrl}
                alt="Ready to ask Nipa"
                className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-white truncate">
                  Image ready for Nipa
                </p>
                <p className="text-[11px] text-white/55 truncate">
                  Speak or type a question about this image
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleUserPrompt("এটা কী? একটু বিস্তারিত বলো।")}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-medium whitespace-nowrap shrink-0"
              >
                Analyze
              </button>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10 shrink-0"
                aria-label="Remove attached image"
              >
                <X size={15} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showTextInput && appState === "idle" && (
            <motion.form
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              onSubmit={handleTextSubmit}
              className="pointer-events-auto w-full max-w-md flex items-center gap-2 bg-[#0a1017]/95 border border-white/15 rounded-full p-1.5 pl-4 shadow-2xl"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={
                  pendingImage
                    ? "Ask Nipa about this image..."
                    : "Type a message to Nipa..."
                }
                className="flex-1 bg-transparent border-none outline-none text-white placeholder:text-white/35 text-sm"
                autoFocus
              />
              <button
                type="submit"
                disabled={!textInput.trim() && !pendingImage}
                className="p-2.5 rounded-full bg-cyan-500/85 hover:bg-cyan-400 disabled:opacity-40 transition-colors text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                aria-label="Send message"
              >
                <Send size={15} />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        {appState === "idle" && !showTextInput && !pendingImage && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleUserPrompt(
                  "আজকের তারিখ, সময়, আবহাওয়া আর প্রধান খবরগুলো সংক্ষেপে বলো।"
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Sun size={13} className="text-amber-300" />
              <span>Daily Briefing</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleTimerCommand({
                  operation: "set",
                  kind: "timer",
                  durationSeconds: 25 * 60,
                  label: "Focus Timer",
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Timer size={13} className="text-cyan-300" />
              <span>Focus Timer · 25m</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCameraModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Camera size={13} className="text-violet-300" />
              <span>Snap & Ask</span>
            </button>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-2.5">
          {appState === "idle" && (
            <>
              <button
                type="button"
                onClick={() => setShowCameraModal(true)}
                className="p-3.5 rounded-full bg-white/5 border border-white/15 hover:bg-white/10 transition-colors shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                title="Camera Snap"
                aria-label="Open Camera Snap"
              >
                <Camera size={18} className="opacity-80" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-3.5 rounded-full bg-white/5 border border-white/15 hover:bg-white/10 transition-colors shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                title="Upload Image"
                aria-label="Upload Image"
              >
                <ImagePlus size={18} className="opacity-80" />
              </button>
            </>
          )}

          <button
            onClick={handleVoiceButton}
            disabled={appState === "processing"}
            className={`
              group relative flex items-center gap-3 px-7 py-3.5 rounded-full font-medium tracking-wide transition-all duration-200 shadow-2xl whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70
              ${
                appState === "listening"
                  ? "bg-violet-500/25 text-violet-200 border border-violet-400/60 hover:bg-violet-500/35"
                  : appState === "speaking"
                  ? "bg-pink-500/20 text-pink-200 border border-pink-400/50 hover:bg-pink-500/30"
                  : appState === "processing"
                  ? "bg-white/5 text-white/60 border border-white/10 cursor-wait"
                  : "bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:scale-[1.03]"
              }
            `}
          >
            {appState === "listening" ? (
              <>
                <MicOff size={19} />
                <span>Done Speaking</span>
              </>
            ) : appState === "processing" ? (
              <>
                <Loader2 size={19} className="animate-spin" />
                <span>Thinking...</span>
              </>
            ) : appState === "speaking" ? (
              <>
                <Volume2 size={19} />
                <span>Stop Speaking</span>
              </>
            ) : (
              <>
                <Mic size={19} />
                <span>Tap to Speak</span>
              </>
            )}
          </button>

          {appState === "idle" && (
            <button
              onClick={() => setShowTextInput(!showTextInput)}
              className="p-3.5 rounded-full bg-white/5 border border-white/15 hover:bg-white/10 transition-colors shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
              title="Type instead"
              aria-label="Toggle text input"
            >
              <Keyboard size={19} className="opacity-75" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
