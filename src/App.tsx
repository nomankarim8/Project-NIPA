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
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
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
import {
  StreamingPcmPlayer,
  getPlaybackAudioMetrics,
  playPCM,
  playSoundEffect,
  stopCurrentAudio,
} from "./utils/audioUtils";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppState,
  type ChatMessage,
  type GroundingSource,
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

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("nipa_chat_history");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse chat history", e);
      }
    }
    return [];
  });
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
    localStorage.setItem("nipa_chat_history", JSON.stringify(messages));
  }, [messages]);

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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [liveCaption, setLiveCaption] = useState<{
    userText: string;
    nipaText: string;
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

  const handleUserPrompt = useCallback(
    async (finalTranscript: string) => {
      const trimmed = finalTranscript.trim();
      if (!trimmed) {
        setAppState("idle");
        return;
      }

      clearCaptionTimer();
      setErrorMessage(null);

      const userMessage: ChatMessage = {
        id: `${Date.now()}-u`,
        sender: "user",
        text: trimmed,
        timestamp: Date.now(),
      };
      const updatedHistory = [...messagesRef.current, userMessage];
      setMessages(updatedHistory);
      setLiveCaption({
        userText: trimmed,
        nipaText: "",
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
              console.error("Streaming TTS sentence error:", ttsErr);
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

        const boundaryRegex = /^([\s\S]{14,}?[.!?।\n]+)\s+([\s\S]*)$/;
        let match = sentenceBuffer.match(boundaryRegex);
        while (match) {
          enqueueSentenceSpeech(match[1]);
          sentenceBuffer = match[2];
          match = sentenceBuffer.match(boundaryRegex);
        }
      };

      try {
        let openedActionUrl: string | undefined;
        let streamedSources: GroundingSource[] = [];

        const result = await streamNipaResponse({
          prompt: trimmed,
          history: updatedHistory,
          mood: currentMood,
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
          id: `${Date.now()}-n`,
          sender: "nipa",
          text: result.text,
          timestamp: Date.now(),
          sources: result.sources.length > 0 ? result.sources : streamedSources,
          actionUrl: result.actionUrl || openedActionUrl,
        };
        setMessages((prev) => [...prev, nipaMessage]);
        setLiveCaption({
          userText: trimmed,
          nipaText: result.text,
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
    [scheduleCaptionFade]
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
          if (!transcript) {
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

  useEffect(() => {
    const isTypingOrModalOpen = () => {
      if (showTextInput || showSettingsModal || showHistoryDrawer || showPermissionModal) {
        return true;
      }
      const tag = document.activeElement?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON";
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      if (isTypingOrModalOpen()) return;

      if (appStateRef.current === "idle") {
        e.preventDefault();
        spaceHeldRef.current = true;
        startSingleVoiceCapture();
      } else if (appStateRef.current === "speaking") {
        e.preventDefault();
        cancelOngoingTurn();
        setAppState("idle");
        scheduleCaptionFade();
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
    startSingleVoiceCapture,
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
    if (!textInput.trim() || appState !== "idle") return;

    playSoundEffect("send", settings.soundEffects);
    const prompt = textInput;
    setTextInput("");
    setShowTextInput(false);
    handleUserPrompt(prompt);
  };

  return (
    <div className="h-[100dvh] w-screen bg-[#050505] text-white flex flex-col items-center justify-between font-sans relative overflow-hidden m-0 p-0">
      {showPermissionModal && (
        <PermissionModal onClose={() => setShowPermissionModal(false)} />
      )}

      <ChatDrawer
        isOpen={showHistoryDrawer}
        messages={messages}
        onClose={() => setShowHistoryDrawer(false)}
        onClearHistory={() => {
          setMessages([]);
          setLiveCaption({ userText: "", nipaText: "", sources: [], visible: false });
          resetNipaSession();
        }}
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
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-md w-[90%] bg-red-950/85 border border-red-500/40 text-red-100 text-xs md:text-sm px-4 py-2.5 rounded-xl backdrop-blur-md shadow-xl flex items-center justify-between gap-3"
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

      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-violet-900/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-cyan-900/15 blur-[120px] rounded-full" />
      </div>

      <header className="absolute top-0 left-0 w-full flex justify-between items-center z-20 shrink-0 px-6 py-4 md:px-10 md:py-5">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-500 via-violet-500 to-pink-500 flex items-center justify-center font-bold text-sm">
            N
          </div>
          <h1 className="text-xl font-semibold tracking-wider text-white/95">Nipa</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowHistoryDrawer(true)}
            className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            title="Conversation History"
            aria-label="Open Conversation History"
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

      <main className="absolute inset-0 flex flex-row items-center justify-between w-full h-full z-10 overflow-hidden pt-20 pb-36 px-6 md:px-12 pointer-events-none">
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

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
          <Visualizer state={appState} getAudioMetrics={getAudioMetrics} />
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

      <footer className="absolute bottom-0 left-0 w-full flex flex-col items-center justify-end pb-5 md:pb-7 px-4 z-20 shrink-0 gap-3 pointer-events-none">
        <AnimatePresence>
          {liveCaption.visible && (liveCaption.userText || liveCaption.nipaText) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto max-w-xl w-full bg-black/55 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center space-y-1.5 shadow-2xl"
            >
              {liveCaption.userText && (
                <p className="text-xs text-violet-200/75 truncate">
                  <span className="font-mono text-violet-300/90 mr-1.5">You:</span>
                  {liveCaption.userText}
                </p>
              )}
              {liveCaption.nipaText && (
                <p className="text-sm md:text-[15px] text-white/95 leading-snug line-clamp-3">
                  <span className="font-mono text-cyan-300 mr-1.5">Nipa:</span>
                  {liveCaption.nipaText}
                </p>
              )}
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
          {showTextInput && appState === "idle" && (
            <motion.form
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              onSubmit={handleTextSubmit}
              className="pointer-events-auto w-full max-w-md flex items-center gap-2 bg-white/5 border border-white/15 rounded-full p-1.5 pl-4 backdrop-blur-md shadow-2xl"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a message to Nipa..."
                className="flex-1 bg-transparent border-none outline-none text-white placeholder:text-white/35 text-sm"
                autoFocus
              />
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="p-2.5 rounded-full bg-cyan-500/80 hover:bg-cyan-500 disabled:opacity-40 disabled:hover:bg-cyan-500/80 transition-colors text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                aria-label="Send message"
              >
                <Send size={15} />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="pointer-events-auto flex items-center gap-3">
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
