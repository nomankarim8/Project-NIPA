import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  Brain,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Pin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type {
  ChatMessage,
  HabitItem,
  HabitKind,
  JournalEntry,
  MemoryCategory,
  MemoryItem,
} from "../types";
import RichCard from "./RichCard";
import HabitsPanel from "./HabitsPanel";
import JournalPanel from "./JournalPanel";

interface ChatDrawerProps {
  isOpen: boolean;
  messages: ChatMessage[];
  memories: MemoryItem[];
  habits: HabitItem[];
  journalEntries: JournalEntry[];
  isSignedIn: boolean;
  userDisplayName?: string;
  onClose: () => void;
  onClearHistory: () => void;
  onTogglePinMessage: (id: string) => void;
  onAddMemory: (content: string, category: MemoryCategory) => void;
  onDeleteMemory: (id: string) => void;
  onCompleteHabit: (id: string) => void;
  onToggleHabitEnabled: (id: string, enabled: boolean) => void;
  onUpdateHabitTime: (id: string, hour: number, minute: number) => void;
  onAddHabit: (title: string, kind: HabitKind, hour: number, minute: number) => void;
  onDeleteHabit: (id: string) => void;
  onAddJournalEntry: (entry: Omit<JournalEntry, "id" | "createdAt">) => void;
  onDeleteJournalEntry: (id: string) => void;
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

type DrawerTab = "history" | "memory" | "habits" | "journal";

const TAB_TITLES: Record<DrawerTab, string> = {
  history: "Conversation History",
  memory: "Memory Vault",
  habits: "Daily Check-Ins",
  journal: "Voice Journal",
};

export default function ChatDrawer({
  isOpen,
  messages,
  memories,
  habits,
  journalEntries,
  isSignedIn,
  userDisplayName,
  onClose,
  onClearHistory,
  onTogglePinMessage,
  onAddMemory,
  onDeleteMemory,
  onCompleteHabit,
  onToggleHabitEnabled,
  onUpdateHabitTime,
  onAddHabit,
  onDeleteHabit,
  onAddJournalEntry,
  onDeleteJournalEntry,
}: ChatDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("history");
  const [historyFilter, setHistoryFilter] = useState<"all" | "pinned">("all");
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

  const pinnedMessages = messages.filter((m) => m.isPinned);
  const displayedMessages = historyFilter === "pinned" ? pinnedMessages : messages;

  const handleSaveMemory = (e: FormEvent) => {
    e.preventDefault();
    const clean = newMemoryText.trim();
    if (clean.length < 2) return;
    onAddMemory(clean, newMemoryCat);
    setNewMemoryText("");
  };

  const handleExportTranscript = () => {
    const sourceList = displayedMessages;
    if (sourceList.length === 0) return;

    const lines: string[] = [
      `# Nipa Conversation Export (${new Date().toLocaleString()})`,
      "",
    ];

    for (const msg of sourceList) {
      const who = msg.sender === "user" ? "You" : "Nipa";
      const time = msg.timestamp
        ? new Date(msg.timestamp).toLocaleString()
        : "";
      const pinTag = msg.isPinned ? " [Pinned]" : "";
      lines.push(`## ${who}${time ? ` · ${time}` : ""}${pinTag}`);
      if (msg.attachmentName) {
        lines.push(`Attachment: ${msg.attachmentName}`);
      }
      lines.push(msg.text);
      if (msg.cards && msg.cards.length > 0) {
        for (const c of msg.cards) {
          lines.push(`> Card (${c.type}): ${c.title}${c.content ? `\n${c.content}` : ""}`);
        }
      }
      if (msg.sources && msg.sources.length > 0) {
        lines.push(
          `Sources: ${msg.sources.map((s) => `${s.title} (${s.uri})`).join(", ")}`
        );
      }
      lines.push("");
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nipa-transcript-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
            aria-label="Assistant Hub Drawer"
            className="fixed top-0 right-0 z-50 h-full w-full max-w-md bg-[#070b10] border-l border-white/10 flex flex-col shadow-2xl"
          >
            <div className="px-6 pt-4 pb-3 border-b border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold tracking-wide text-white truncate">
                    {TAB_TITLES[activeTab]}
                  </h2>
                  <p className="text-xs text-white/45 truncate">
                    {isSignedIn
                      ? `Cloud synced · ${userDisplayName || "Signed in"}`
                      : "Local device mode · Sign in to sync"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {activeTab === "history" && displayedMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportTranscript}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-cyan-200 hover:bg-white/5 transition-colors whitespace-nowrap"
                      title="Export conversation transcript (.md)"
                    >
                      <Download size={13} />
                      <span>Export</span>
                    </button>
                  )}
                  {activeTab === "history" && messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmClear) {
                          onClearHistory();
                          setConfirmClear(false);
                        } else {
                          setConfirmClear(true);
                        }
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                        confirmClear
                          ? "bg-red-500/20 text-red-300 border border-red-500/40"
                          : "text-white/60 hover:text-red-300 hover:bg-white/5"
                      }`}
                      title="Clear conversation history"
                    >
                      <Trash2 size={13} />
                      <span>{confirmClear ? "Confirm" : "Clear"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                    aria-label="Close drawer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap text-center ${
                    activeTab === "history"
                      ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/35"
                      : "text-white/60 hover:text-white border border-transparent"
                  }`}
                >
                  Chat ({messages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("memory")}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    activeTab === "memory"
                      ? "bg-violet-500/25 text-violet-200 border border-violet-400/35"
                      : "text-white/60 hover:text-white border border-transparent"
                  }`}
                >
                  <Brain size={12} />
                  <span>Vault</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("habits")}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    activeTab === "habits"
                      ? "bg-amber-500/20 text-amber-200 border border-amber-400/35"
                      : "text-white/60 hover:text-white border border-transparent"
                  }`}
                >
                  <Flame size={12} />
                  <span>Habits</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("journal")}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    activeTab === "journal"
                      ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/35"
                      : "text-white/60 hover:text-white border border-transparent"
                  }`}
                >
                  <BookOpen size={12} />
                  <span>Journal</span>
                </button>
              </div>

              {activeTab === "history" && messages.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryFilter("all")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      historyFilter === "all"
                        ? "bg-white/15 text-white"
                        : "text-white/50 hover:text-white/80"
                    }`}
                  >
                    All ({messages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryFilter("pinned")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      historyFilter === "pinned"
                        ? "bg-amber-500/20 text-amber-200 border border-amber-400/35"
                        : "text-white/50 hover:text-white/80"
                    }`}
                  >
                    <Pin size={11} />
                    <span>Pinned ({pinnedMessages.length})</span>
                  </button>
                </div>
              )}
            </div>

            {activeTab === "history" ? (
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 scrollbar-hide">
                {displayedMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6">
                    <p className="text-white/60 text-sm">
                      {historyFilter === "pinned"
                        ? "No pinned messages yet."
                        : "No conversations yet."}
                    </p>
                    <p className="text-white/35 text-xs mt-1.5">
                      {historyFilter === "pinned"
                        ? "Click the pin icon on any message to bookmark it here."
                        : "Tap the mic, snap a screen/photo, drop a file, or hold Spacebar to talk with Nipa."}
                    </p>
                  </div>
                ) : (
                  displayedMessages.map((msg) => {
                    const isUser = msg.sender === "user";
                    const timeStr = formatTime(msg.timestamp);
                    return (
                      <div
                        key={msg.id}
                        className="pb-4 border-b border-white/[0.06] last:border-b-0"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 text-xs font-mono text-white/45">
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
                          <button
                            type="button"
                            onClick={() => onTogglePinMessage(msg.id)}
                            className={`p-1 rounded-md transition-colors ${
                              msg.isPinned
                                ? "text-amber-300 bg-amber-500/15"
                                : "text-white/30 hover:text-white/75 hover:bg-white/5"
                            }`}
                            title={msg.isPinned ? "Unpin message" : "Pin message"}
                            aria-label={msg.isPinned ? "Unpin message" : "Pin message"}
                          >
                            <Pin size={12} />
                          </button>
                        </div>

                        {msg.imageThumb && (
                          <img
                            src={msg.imageThumb}
                            alt="Shared with Nipa"
                            referrerPolicy="no-referrer"
                            className="mb-2.5 rounded-lg max-h-36 w-auto border border-white/10 object-cover"
                          />
                        )}
                        {msg.attachmentName && (
                          <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.05] border border-white/10 text-[11px] text-cyan-200">
                            <FileText size={12} />
                            <span className="truncate max-w-[240px]">
                              {msg.attachmentName}
                            </span>
                          </div>
                        )}
                        <p className="text-sm md:text-[15px] leading-relaxed text-white/90 whitespace-pre-wrap">
                          {msg.text}
                        </p>

                        {msg.cards && msg.cards.length > 0 && (
                          <div className="mt-2.5 space-y-2">
                            {msg.cards.map((card) => (
                              <div key={card.id}>
                                <RichCard card={card} />
                              </div>
                            ))}
                          </div>
                        )}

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
            ) : activeTab === "memory" ? (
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
            ) : activeTab === "habits" ? (
              <HabitsPanel
                habits={habits}
                onCompleteHabit={onCompleteHabit}
                onToggleHabitEnabled={onToggleHabitEnabled}
                onUpdateHabitTime={onUpdateHabitTime}
                onAddHabit={onAddHabit}
                onDeleteHabit={onDeleteHabit}
              />
            ) : (
              <JournalPanel
                entries={journalEntries}
                onAddEntry={onAddJournalEntry}
                onDeleteEntry={onDeleteJournalEntry}
              />
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
