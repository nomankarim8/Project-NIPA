import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, Trash2, X } from "lucide-react";
import type { ChatMessage } from "../types";

interface ChatDrawerProps {
  isOpen: boolean;
  messages: ChatMessage[];
  onClose: () => void;
  onClearHistory: () => void;
}

function formatTime(timestamp?: number): string {
  if (!timestamp) return "";
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function ChatDrawer({
  isOpen,
  messages,
  onClose,
  onClearHistory,
}: ChatDrawerProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Conversation History"
            className="fixed top-0 right-0 z-50 h-full w-full max-w-md bg-[#070b10]/95 backdrop-blur-xl border-l border-white/10 flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-lg font-semibold tracking-wide text-white">
                  Conversation History
                </h2>
                <span className="text-xs font-mono tabular-nums text-white/45">
                  {messages.length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {messages.length > 0 && (
                  <button
                    onClick={() => {
                      if (confirmClear) {
                        onClearHistory();
                        setConfirmClear(false);
                      } else {
                        setConfirmClear(true);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                      confirmClear
                        ? "bg-red-500/20 text-red-300 border border-red-500/40"
                        : "text-white/60 hover:text-red-300 hover:bg-white/5"
                    }`}
                    title="Clear conversation history"
                  >
                    <Trash2 size={14} />
                    <span>{confirmClear ? "Confirm Clear" : "Clear"}</span>
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                  aria-label="Close history"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 scrollbar-hide">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6">
                  <p className="text-white/60 text-sm">
                    No conversations yet.
                  </p>
                  <p className="text-white/35 text-xs mt-1.5">
                    Tap the mic or hold Spacebar to talk with Nipa.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.sender === "user";
                  const timeStr = formatTime(msg.timestamp);
                  return (
                    <div
                      key={msg.id}
                      className="pb-4 border-b border-white/[0.06] last:border-b-0"
                    >
                      <div className="flex items-center gap-2 text-xs font-mono text-white/45 mb-1.5">
                        <span className={isUser ? "text-violet-300" : "text-cyan-300"}>
                          {isUser ? "You" : "Nipa"}
                        </span>
                        {timeStr && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{timeStr}</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm md:text-[15px] leading-relaxed text-white/90 whitespace-pre-wrap">
                        {msg.text}
                      </p>
                      {msg.actionUrl && /^https:\/\//i.test(msg.actionUrl) && (
                        <a
                          href={msg.actionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 mt-2 text-xs text-cyan-300 hover:text-cyan-200 underline underline-offset-4"
                        >
                          <span>Opened link</span>
                          <ExternalLink size={12} />
                        </a>
                      )}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
                          <span>Sources:</span>
                          {msg.sources.map((src) => (
                            <a
                              key={src.uri}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-cyan-300/80 hover:text-cyan-200 underline underline-offset-4 max-w-[200px] truncate"
                            >
                              <span className="truncate">{src.title}</span>
                              <ExternalLink size={11} className="shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
