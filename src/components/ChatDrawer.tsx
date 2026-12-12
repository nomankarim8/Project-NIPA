import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Brain, ExternalLink, Plus, Trash2, X } from "lucide-react";
import type { ChatMessage, MemoryCategory, MemoryItem } from "../types";

interface ChatDrawerProps {
  isOpen: boolean;
  messages: ChatMessage[];
  memories: MemoryItem[];
  isSignedIn: boolean;
  userDisplayName?: string;
  onClose: () => void;
  onClearHistory: () => void;
  onAddMemory: (content: string, category: MemoryCategory) => void;
  onDeleteMemory: (id: string) => void;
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

function formatShortDate(timestamp?: number): string {
  if (!timestamp) return "";
  try {
    return new Date(timestamp).toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  preference: "Preference",
  routine: "Routine",
  fact: "Fact",
  task: "Task",
};

export default function ChatDrawer({
  isOpen,
  messages,
  memories,
  isSignedIn,
  userDisplayName,
  onClose,
  onClearHistory,
  onAddMemory,
  onDeleteMemory,
}: ChatDrawerProps) {
  const [activeTab, setActiveTab] = useState<"history" | "memory">("history");
  const [confirmClear, setConfirmClear] = useState(false);
  const [newMemoryText, setNewMemoryText] = useState("");
  const [newMemoryCat, setNewMemoryCat] = useState<MemoryCategory>("fact");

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

  const handleSaveMemory = (e: FormEvent) => {
    e.preventDefault();
    const clean = newMemoryText.trim();
    if (clean.length < 2) return;
    onAddMemory(clean, newMemoryCat);
    setNewMemoryText("");
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/75"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Conversation History and Memory Vault"
            className="fixed top-0 right-0 z-50 h-full w-full max-w-md bg-[#070b10] border-l border-white/10 flex flex-col shadow-2xl"
          >
            <div className="px-6 pt-4 pb-3 border-b border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold tracking-wide text-white">
                    {activeTab === "history" ? "Conversation History" : "Memory Vault"}
                  </h2>
                  <p className="text-xs text-white/45">
                    {isSignedIn
                      ? `Cloud synced · ${userDisplayName || "Signed in"}`
                      : "Local device mode · Sign in to sync across devices"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {activeTab === "history" && messages.length > 0 && (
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
                    aria-label="Close drawer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === "history"
                      ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/35"
                      : "text-white/60 hover:text-white border border-transparent"
                  }`}
                >
                  History ({messages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("memory")}
                  className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                    activeTab === "memory"
                      ? "bg-violet-500/25 text-violet-200 border border-violet-400/35"
                      : "text-white/60 hover:text-white border border-transparent"
                  }`}
                >
                  <Brain size={13} />
                  <span>Memory Vault ({memories.length})</span>
                </button>
              </div>
            </div>

            {activeTab === "history" ? (
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 scrollbar-hide">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6">
                    <p className="text-white/60 text-sm">No conversations yet.</p>
                    <p className="text-white/35 text-xs mt-1.5">
                      Tap the mic, snap a photo, or hold Spacebar to talk with Nipa.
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
                        {msg.imageThumb && (
                          <img
                            src={msg.imageThumb}
                            alt="Shared with Nipa"
                            referrerPolicy="no-referrer"
                            className="mb-2.5 rounded-lg max-h-36 w-auto border border-white/10 object-cover"
                          />
                        )}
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
            ) : (
              <div className="flex-1 flex flex-col overflow-hidden">
                <form
                  onSubmit={handleSaveMemory}
                  className="px-6 py-4 border-b border-white/10 space-y-2.5"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newMemoryText}
                      onChange={(e) => setNewMemoryText(e.target.value)}
                      maxLength={500}
                      placeholder="Add something for Nipa to remember..."
                      className="flex-1 bg-white/[0.04] border border-white/12 rounded-lg px-3 py-2 text-xs md:text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-cyan-400/50"
                    />
                    <button
                      type="submit"
                      disabled={newMemoryText.trim().length < 2}
                      className="px-3 py-2 rounded-lg bg-violet-500/25 hover:bg-violet-500/35 disabled:opacity-40 border border-violet-400/40 text-violet-200 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Plus size={14} />
                      <span>Save</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(["preference", "routine", "fact", "task"] as MemoryCategory[]).map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewMemoryCat(cat)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                            newMemoryCat === cat
                              ? "bg-white/15 text-white"
                              : "text-white/50 hover:text-white/80"
                          }`}
                        >
                          {CATEGORY_LABELS[cat]}
                        </button>
                      )
                    )}
                  </div>
                </form>

                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 scrollbar-hide">
                  {memories.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-4">
                      <p className="text-white/60 text-sm">Memory Vault is empty.</p>
                      <p className="text-white/35 text-xs mt-1.5">
                        Tell Nipa your preferences or routines (e.g. &ldquo;Remember I love black coffee&rdquo;) and she&apos;ll store them here automatically.
                      </p>
                    </div>
                  ) : (
                    memories.map((mem) => (
                      <div
                        key={mem.id}
                        className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/[0.06] last:border-b-0"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs font-mono text-white/45">
                            <span className="text-violet-300">
                              {CATEGORY_LABELS[mem.category]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatShortDate(mem.updatedAt)}
                            </span>
                          </div>
                          <p className="text-sm text-white/90 leading-relaxed break-words">
                            {mem.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(mem.id)}
                          className="p-1.5 rounded-lg text-white/40 hover:text-red-300 hover:bg-white/5 transition-colors shrink-0"
                          title="Forget memory"
                          aria-label="Forget memory"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
