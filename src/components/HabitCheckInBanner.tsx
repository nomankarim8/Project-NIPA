import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Flame, Sparkles, X } from "lucide-react";
import type { HabitItem } from "../types";

interface HabitCheckInBannerProps {
  habit: HabitItem | null;
  onComplete: (habitId: string) => void;
  onAskNipa: (habit: HabitItem) => void;
  onDismiss: (habitId: string) => void;
}

export default function HabitCheckInBanner({
  habit,
  onComplete,
  onAskNipa,
  onDismiss,
}: HabitCheckInBannerProps) {
  return (
    <AnimatePresence>
      {habit && (
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="w-full max-w-md bg-[#08101a]/95 border border-cyan-400/40 rounded-xl px-3.5 py-2.5 shadow-2xl flex items-center justify-between gap-2.5"
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
              <Flame size={16} className="text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                Daily Check-In · {habit.title}
              </p>
              <p className="text-[11px] text-white/55 font-mono truncate">
                Current streak: {habit.streak}d
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onComplete(habit.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-[11px] font-medium text-emerald-200 transition-colors"
            >
              <CheckCircle2 size={12} />
              <span>Done</span>
            </button>
            <button
              type="button"
              onClick={() => onAskNipa(habit)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[11px] font-medium text-cyan-200 transition-colors"
              title="Run voice check-in with Nipa"
            >
              <Sparkles size={12} />
            </button>
            <button
              type="button"
              onClick={() => onDismiss(habit.id)}
              className="p-1.5 rounded-lg text-white/45 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Dismiss check-in"
            >
              <X size={13} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
