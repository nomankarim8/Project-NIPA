import { BellRing, Pause, Play, Timer, X } from "lucide-react";
import type { HudTimer } from "../types";

interface TimerHudProps {
  timers: HudTimer[];
  onTogglePause: (id: string) => void;
  onDismissOrRemove: (id: string) => void;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(
      secs
    ).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function TimerHud({
  timers,
  onTogglePause,
  onDismissOrRemove,
}: TimerHudProps) {
  if (timers.length === 0) return null;

  return (
    <div
      className="pointer-events-auto flex flex-col gap-2 max-w-[260px] w-full"
      aria-label="Active Timers and Reminders"
    >
      {timers.map((timer) => {
        const isRinging = timer.status === "ringing";
        const isPaused = timer.status === "paused";
        const progress =
          timer.totalMs > 0
            ? Math.max(0, Math.min(1, timer.remainingMs / timer.totalMs))
            : 0;

        return (
          <div
            key={timer.id}
            className={`rounded-xl border px-3.5 py-2.5 shadow-xl transition-colors ${
              isRinging
                ? "bg-amber-950/90 border-amber-400/70 text-amber-100"
                : "bg-[#080d14]/90 border-white/12 text-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {isRinging ? (
                  <BellRing size={15} className="text-amber-300 shrink-0" />
                ) : (
                  <Timer size={15} className="text-cyan-300 shrink-0" />
                )}
                <span className="text-xs font-medium truncate">
                  {timer.label}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!isRinging && (
                  <button
                    type="button"
                    onClick={() => onTogglePause(timer.id)}
                    className="p-1 rounded-md text-white/65 hover:text-white hover:bg-white/10 transition-colors"
                    title={isPaused ? "Resume" : "Pause"}
                    aria-label={isPaused ? "Resume timer" : "Pause timer"}
                  >
                    {isPaused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDismissOrRemove(timer.id)}
                  className="p-1 rounded-md text-white/65 hover:text-white hover:bg-white/10 transition-colors"
                  title={isRinging ? "Dismiss alert" : "Cancel timer"}
                  aria-label={isRinging ? "Dismiss alert" : "Cancel timer"}
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-mono tabular-nums text-lg font-semibold tracking-wider">
                {isRinging ? "00:00" : formatCountdown(timer.remainingMs)}
              </span>
              <span className="text-[11px] font-mono text-white/55">
                {isRinging
                  ? "Complete"
                  : isPaused
                  ? "Paused"
                  : timer.kind === "reminder"
                  ? "Reminder"
                  : "Running"}
              </span>
            </div>

            <div className="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  isRinging
                    ? "bg-amber-400 w-full"
                    : isPaused
                    ? "bg-white/40"
                    : "bg-cyan-400"
                }`}
                style={{ width: isRinging ? "100%" : `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
