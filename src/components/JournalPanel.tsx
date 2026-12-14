import { useState, type FormEvent } from "react";
import { Plus, Smile, Trash2, Wallet } from "lucide-react";
import type { ExpenseCategory, JournalEntry, MoodTag } from "../types";

interface JournalPanelProps {
  entries: JournalEntry[];
  onAddEntry: (entry: Omit<JournalEntry, "id" | "createdAt">) => void;
  onDeleteEntry: (id: string) => void;
}

const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string; color: string }[] = [
  { id: "food", label: "Food", color: "#22d3ee" },
  { id: "transport", label: "Transport", color: "#a78bfa" },
  { id: "shopping", label: "Shopping", color: "#f472b6" },
  { id: "bills", label: "Bills", color: "#fbbf24" },
  { id: "health", label: "Health", color: "#34d399" },
  { id: "other", label: "Other", color: "#94a3b8" },
];

const MOOD_OPTIONS: { id: MoodTag; label: string; score: number }[] = [
  { id: "happy", label: "Happy", score: 5 },
  { id: "excited", label: "Excited", score: 5 },
  { id: "focused", label: "Focused", score: 4 },
  { id: "calm", label: "Calm", score: 4 },
  { id: "tired", label: "Tired", score: 2 },
  { id: "stressed", label: "Stressed", score: 2 },
];

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function JournalPanel({
  entries,
  onAddEntry,
  onDeleteEntry,
}: JournalPanelProps) {
  const [range, setRange] = useState<"7d" | "all">("7d");
  const [entryKind, setEntryKind] = useState<"expense" | "mood">("expense");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>("food");
  const [moodTag, setMoodTag] = useState<MoodTag>("focused");

  const cutoff = range === "7d" ? Date.now() - 7 * 24 * 60 * 60 * 1000 : 0;
  const filtered = entries.filter((e) => e.createdAt >= cutoff);

  const expenses = filtered.filter((e) => e.kind === "expense");
  const moods = filtered.filter((e) => e.kind === "mood");

  const totalSpend = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const primaryCurrency = expenses[0]?.currency || "BDT";

  const categoryTotals: Record<ExpenseCategory, number> = {
    food: 0,
    transport: 0,
    shopping: 0,
    bills: 0,
    health: 0,
    other: 0,
  };
  for (const exp of expenses) {
    const cat = exp.expenseCategory || "other";
    categoryTotals[cat] += exp.amount || 0;
  }
  const maxCategoryValue = Math.max(1, ...Object.values(categoryTotals));

  const avgMood =
    moods.length > 0
      ? (
          moods.reduce((sum, m) => sum + (m.moodScore || 4), 0) / moods.length
        ).toFixed(1)
      : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    if (entryKind === "expense") {
      const numeric = Math.max(0, Number(amount) || 0);
      onAddEntry({
        kind: "expense",
        title: clean,
        amount: numeric,
        currency: "BDT",
        expenseCategory,
      });
      setAmount("");
    } else {
      const moodMeta = MOOD_OPTIONS.find((m) => m.id === moodTag);
      onAddEntry({
        kind: "mood",
        title: clean,
        moodTag,
        moodScore: moodMeta?.score || 4,
      });
    }
    setTitle("");
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-6 py-3 border-b border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRange("7d")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                range === "7d"
                  ? "bg-white/15 text-white"
                  : "text-white/50 hover:text-white/80"
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => setRange("all")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                range === "all"
                  ? "bg-white/15 text-white"
                  : "text-white/50 hover:text-white/80"
              }`}
            >
              All Time
            </button>
          </div>
          <span className="text-[11px] font-mono text-white/45">
            Say &ldquo;Spent 450 taka...&rdquo;
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-cyan-500/[0.08] border border-cyan-400/25 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-cyan-200/75 uppercase">
              <Wallet size={12} />
              <span>Total Spend</span>
            </div>
            <p className="text-base font-semibold text-white mt-0.5 tabular-nums">
              {totalSpend.toLocaleString()} {primaryCurrency}
            </p>
          </div>
          <div className="rounded-xl bg-violet-500/[0.08] border border-violet-400/25 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-violet-200/75 uppercase">
              <Smile size={12} />
              <span>Mood Avg</span>
            </div>
            <p className="text-base font-semibold text-white mt-0.5 tabular-nums">
              {avgMood ? `${avgMood} / 5 (${moods.length})` : "No logs yet"}
            </p>
          </div>
        </div>

        {expenses.length > 0 && (
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
            <p className="text-[11px] font-mono text-white/55 uppercase">
              Expense Breakdown
            </p>
            <div className="space-y-1.5">
              {EXPENSE_CATEGORIES.filter((c) => categoryTotals[c.id] > 0).map(
                (cat) => {
                  const val = categoryTotals[cat.id];
                  const pct = Math.max(6, Math.round((val / maxCategoryValue) * 100));
                  return (
                    <div key={cat.id} className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white/75">{cat.label}</span>
                        <span className="font-mono text-white/85 tabular-nums">
                          {val.toLocaleString()} {primaryCurrency}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="px-6 py-3 border-b border-white/10 space-y-2"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEntryKind("expense")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
              entryKind === "expense"
                ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/35"
                : "text-white/50 hover:text-white"
            }`}
          >
            + Expense
          </button>
          <button
            type="button"
            onClick={() => setEntryKind("mood")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
              entryKind === "mood"
                ? "bg-violet-500/20 text-violet-200 border border-violet-400/35"
                : "text-white/50 hover:text-white"
            }`}
          >
            + Mood Note
          </button>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            placeholder={
              entryKind === "expense" ? "Item (e.g. Coffee)..." : "How are you feeling?"
            }
            className="flex-1 min-w-0 bg-white/[0.04] border border-white/12 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-cyan-400/50"
          />
          {entryKind === "expense" ? (
            <input
              type="number"
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="BDT"
              className="w-20 bg-white/[0.04] border border-white/12 rounded-lg px-2 py-1.5 text-xs text-white font-mono placeholder:text-white/35 focus:outline-none focus:border-cyan-400/50"
            />
          ) : null}
          <button
            type="submit"
            disabled={!title.trim()}
            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 border border-white/15 text-xs text-white inline-flex items-center gap-1 shrink-0"
          >
            <Plus size={13} />
            <span>Log</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {entryKind === "expense"
            ? EXPENSE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setExpenseCategory(c.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                    expenseCategory === c.id
                      ? "bg-white/15 text-white"
                      : "text-white/45 hover:text-white/80"
                  }`}
                >
                  {c.label}
                </button>
              ))
            : MOOD_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMoodTag(m.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                    moodTag === m.id
                      ? "bg-white/15 text-white"
                      : "text-white/45 hover:text-white/80"
                  }`}
                >
                  {m.label}
                </button>
              ))}
        </div>
      </form>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 scrollbar-hide">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <p className="text-white/60 text-sm">No journal logs yet.</p>
            <p className="text-white/35 text-xs mt-1.5">
              Tell Nipa &ldquo;Spent 450 taka on lunch&rdquo; or &ldquo;Log today&apos;s mood&rdquo; to track everything hands-free.
            </p>
          </div>
        ) : (
          filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex items-start justify-between gap-2.5 pb-3 border-b border-white/[0.06] last:border-b-0"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  <span
                    className={
                      entry.kind === "expense" ? "text-cyan-300" : "text-violet-300"
                    }
                  >
                    {entry.kind === "expense"
                      ? (entry.expenseCategory || "expense").toUpperCase()
                      : (entry.moodTag || "mood").toUpperCase()}
                  </span>
                  <span className="text-white/35">·</span>
                  <span className="text-white/45">{formatDate(entry.createdAt)}</span>
                </div>
                <p className="text-sm text-white/90 font-medium mt-0.5 break-words">
                  {entry.title}
                </p>
                {entry.note && (
                  <p className="text-xs text-white/55 mt-0.5 break-words">
                    {entry.note}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {entry.kind === "expense" && typeof entry.amount === "number" && (
                  <span className="text-xs font-mono font-semibold text-cyan-200 tabular-nums">
                    {entry.amount.toLocaleString()} {entry.currency || "BDT"}
                  </span>
                )}
                {entry.kind === "mood" && typeof entry.moodScore === "number" && (
                  <span className="text-xs font-mono text-violet-200 tabular-nums">
                    {entry.moodScore}/5
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  className="p-1.5 rounded-lg text-white/35 hover:text-red-300 hover:bg-white/5 transition-colors"
                  aria-label="Delete journal entry"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
