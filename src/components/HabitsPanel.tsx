import { useState, type FormEvent } from "react";
import { Check, Flame, Plus, Trash2 } from "lucide-react";
import type { HabitItem, HabitKind } from "../types";

interface HabitsPanelProps {
  habits: HabitItem[];
  onCompleteHabit: (id: string) => void;
  onToggleHabitEnabled: (id: string, enabled: boolean) => void;
  onUpdateHabitTime: (id: string, hour: number, minute: number) => void;
  onAddHabit: (title: string, kind: HabitKind, hour: number, minute: number) => void;
  onDeleteHabit: (id: string) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatClock(hour: number, minute: number): string {
  const h = String(hour).padStart(2, "0");
  const m = String(minute).padStart(2, "0");
  return `${h}:${m}`;
}

export default function HabitsPanel({
  habits,
  onCompleteHabit,
  onToggleHabitEnabled,
  onUpdateHabitTime,
  onAddHabit,
  onDeleteHabit,
}: HabitsPanelProps) {
  const [title, setTitle] = useState("");
  const [timeStr, setTimeStr] = useState("09:00");
  const todayStr = getTodayDateString();

  const totalStreaks = habits.reduce((sum, h) => sum + h.streak, 0);
  const completedToday = habits.filter(
    (h) => h.lastCompletedDate === todayStr
  ).length;

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (clean.length < 2) return;
    const [hStr, mStr] = timeStr.split(":");
    const hour = Math.max(0, Math.min(23, Number(hStr) || 9));
    const minute = Math.max(0, Math.min(59, Number(mStr) || 0));
    onAddHabit(clean, "custom", hour, minute);
    setTitle("");
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-6 py-3.5 border-b border-white/10 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2">
          <p className="text-[11px] font-mono text-white/45 uppercase">
            Done Today
          </p>
          <p className="text-lg font-semibold text-white mt-0.5 tabular-nums">
            {completedToday} / {habits.length}
          </p>
        </div>
        <div className="rounded-xl bg-amber-500/[0.08] border border-amber-400/25 px-3 py-2">
          <p className="text-[11px] font-mono text-amber-200/75 uppercase">
            Total Streak Days
          </p>
          <p className="text-lg font-semibold text-amber-200 mt-0.5 tabular-nums flex items-center gap-1.5">
            <Flame size={15} className="text-amber-300" />
            <span>{totalStreaks}</span>
          </p>
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="px-6 py-3 border-b border-white/10 flex gap-2"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
          placeholder="New daily habit (e.g. Walk 20m)..."
          className="flex-1 min-w-0 bg-white/[0.04] border border-white/12 rounded-lg px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-cyan-400/50"
        />
        <input
          type="time"
          value={timeStr}
          onChange={(e) => setTimeStr(e.target.value)}
          className="bg-white/[0.04] border border-white/12 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400/50"
          aria-label="Reminder time"
        />
        <button
          type="submit"
          disabled={title.trim().length < 2}
          className="px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 border border-cyan-400/40 text-cyan-200 text-xs font-medium inline-flex items-center gap-1 shrink-0"
        >
          <Plus size={14} />
          <span>Add</span>
        </button>
      </form>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 scrollbar-hide">
        {habits.map((habit) => {
          const isDoneToday = habit.lastCompletedDate === todayStr;
          return (
            <div
              key={habit.id}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-white truncate">
                      {habit.title}
                    </p>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 text-[10px] font-mono shrink-0">
                      <Flame size={10} />
                      {habit.streak}d
                    </span>
                  </div>
                  <p className="text-[11px] text-white/45 font-mono mt-0.5">
                    Best: {habit.bestStreak}d · Total: {habit.totalCompletions}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onCompleteHabit(habit.id)}
                  disabled={isDoneToday}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors shrink-0 ${
                    isDoneToday
                      ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200 cursor-default"
                      : "bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/40 text-cyan-100"
                  }`}
                >
                  <Check size={13} />
                  <span>{isDoneToday ? "Checked In" : "Check In"}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={formatClock(habit.reminderHour, habit.reminderMinute)}
                    onChange={(e) => {
                      const [hStr, mStr] = e.target.value.split(":");
                      const h = Number(hStr);
                      const m = Number(mStr);
                      if (Number.isFinite(h) && Number.isFinite(m)) {
                        onUpdateHabitTime(habit.id, h, m);
                      }
                    }}
                    className="bg-black/40 border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-white/80 focus:outline-none focus:border-cyan-400/50"
                    aria-label={`Schedule time for ${habit.title}`}
                  />
                  <button
                    type="button"
                    onClick={() => onToggleHabitEnabled(habit.id, !habit.enabled)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                      habit.enabled
                        ? "bg-violet-500/20 border-violet-400/40 text-violet-200"
                        : "bg-white/5 border-white/10 text-white/45"
                    }`}
                  >
                    {habit.enabled ? "HUD Alert On" : "Paused"}
                  </button>
                </div>

                {habit.kind === "custom" && (
                  <button
                    type="button"
                    onClick={() => onDeleteHabit(habit.id)}
                    className="p-1.5 rounded-lg text-white/35 hover:text-red-300 hover:bg-white/5 transition-colors"
                    aria-label={`Delete ${habit.title}`}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
