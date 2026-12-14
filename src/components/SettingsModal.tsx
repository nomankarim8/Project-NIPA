import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, MapPin, X } from "lucide-react";
import type {
  AppSettings,
  ContextMode,
  LanguageMode,
  MoodIntensity,
  UserLocation,
  VoiceName,
} from "../types";
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionState,
} from "../utils/notificationUtils";
import {
  getGeoPermissionState,
  requestBrowserLocation,
} from "../utils/locationUtils";
import PWAInstallButton from "./PWAInstallButton";

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  userLocation: UserLocation | null;
  onUpdate: (next: AppSettings) => void;
  onLocationUpdated: (loc: UserLocation | null) => void;
  onClose: () => void;
}

const SILENCE_OPTIONS: { label: string; value: AppSettings["silenceTimeoutMs"] }[] = [
  { label: "Fast · 0.9s", value: 900 },
  { label: "Normal · 1.5s", value: 1500 },
  { label: "Patient · 2.5s", value: 2500 },
];

const MOOD_OPTIONS: { label: string; value: MoodIntensity }[] = [
  { label: "Chill", value: "chill" },
  { label: "Balanced", value: "balanced" },
  { label: "Full Drama", value: "dramatic" },
];

const CONTEXT_MODES: { label: string; value: ContextMode }[] = [
  { label: "Standard", value: "standard" },
  { label: "Developer", value: "developer" },
  { label: "Study Tutor", value: "tutor" },
  { label: "Travel", value: "travel" },
];

const VOICE_OPTIONS: { label: string; value: VoiceName }[] = [
  { label: "Kore", value: "Kore" },
  { label: "Zephyr", value: "Zephyr" },
  { label: "Puck", value: "Puck" },
  { label: "Charon", value: "Charon" },
  { label: "Fenrir", value: "Fenrir" },
];

const LANGUAGE_OPTIONS: { label: string; value: LanguageMode }[] = [
  { label: "বাংলা (Pure)", value: "bengali" },
  { label: "Banglish", value: "banglish" },
  { label: "English", value: "english" },
];

export default function SettingsModal({
  isOpen,
  settings,
  userLocation,
  onUpdate,
  onLocationUpdated,
  onClose,
}: SettingsModalProps) {
  const [notifPermission, setNotifPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermission());
  const [geoPermission, setGeoPermission] = useState<
    "granted" | "prompt" | "denied" | "unsupported"
  >("prompt");
  const [requestingGeo, setRequestingGeo] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNotifPermission(getNotificationPermission());
    void getGeoPermissionState().then(setGeoPermission);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const handleEnableNotifications = async () => {
    const next = await requestNotificationPermission();
    setNotifPermission(next);
  };

  const handleEnableLocation = async () => {
    setRequestingGeo(true);
    try {
      const loc = await requestBrowserLocation();
      onLocationUpdated(loc);
      const state = await getGeoPermissionState();
      setGeoPermission(state);
    } finally {
      setRequestingGeo(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Assistant Settings"
            className="relative z-10 w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#0a0f16] border border-white/10 rounded-2xl p-6 shadow-2xl space-y-5 scrollbar-hide"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <h2 className="text-lg font-semibold tracking-wide text-white">
                Assistant Settings
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                aria-label="Close settings"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <label className="text-sm font-medium text-white/85">
                    Context Mode
                  </label>
                  <span className="text-xs text-white/45">
                    Tailors reasoning & cards
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                  {CONTEXT_MODES.map((opt) => {
                    const active = settings.contextMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdate({ ...settings, contextMode: opt.value })
                        }
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                          active
                            ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40"
                            : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <label className="text-sm font-medium text-white/85">
                    Voice Persona
                  </label>
                  <span className="text-xs text-white/45">
                    Gemini voice timbre
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                  {VOICE_OPTIONS.map((opt) => {
                    const active = settings.voiceName === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdate({ ...settings, voiceName: opt.value })
                        }
                        className={`py-1.5 px-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                          active
                            ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40"
                            : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <label className="text-sm font-medium text-white/85">
                    Reply Language
                  </label>
                  <span className="text-xs text-white/45">
                    Spoken & written style
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const active = settings.languageMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdate({ ...settings, languageMode: opt.value })
                        }
                        className={`py-2 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                          active
                            ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                            : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <label className="text-sm font-medium text-white/85">
                    Silence Auto-Stop
                  </label>
                  <span className="text-xs text-white/45">
                    Pause before sending
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                  {SILENCE_OPTIONS.map((opt) => {
                    const active = settings.silenceTimeoutMs === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdate({ ...settings, silenceTimeoutMs: opt.value })
                        }
                        className={`py-2 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                          active
                            ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40"
                            : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <label className="text-sm font-medium text-white/85">
                    Mood Intensity
                  </label>
                  <span className="text-xs text-white/45">
                    Nipa&apos;s attitude
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
                  {MOOD_OPTIONS.map((opt) => {
                    const active = settings.mood === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdate({ ...settings, mood: opt.value })}
                        className={`py-2 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                          active
                            ? "bg-violet-500/25 text-violet-200 border border-violet-400/40"
                            : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-white/85">
                    Sound Effects
                  </p>
                  <p className="text-xs text-white/45">
                    Subtle chimes when listening and sending
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.soundEffects}
                  onClick={() =>
                    onUpdate({
                      ...settings,
                      soundEffects: !settings.soundEffects,
                    })
                  }
                  className={`relative w-12 h-7 rounded-full transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                    settings.soundEffects
                      ? "bg-cyan-500/35 border-cyan-400/60"
                      : "bg-white/10 border-white/15"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      settings.soundEffects ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-white/85">
                    Location Access (Maps)
                  </p>
                  <p className="text-xs text-white/45">
                    Used for nearby places & live commute ETA
                  </p>
                </div>
                {userLocation || geoPermission === "granted" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200">
                    <MapPin size={12} />
                    <span>{userLocation ? "Active" : "Granted"}</span>
                  </span>
                ) : geoPermission === "unsupported" ? (
                  <span className="text-xs text-white/40">Unsupported</span>
                ) : geoPermission === "denied" ? (
                  <span className="text-xs text-amber-300/80">Blocked in browser</span>
                ) : (
                  <button
                    type="button"
                    disabled={requestingGeo}
                    onClick={handleEnableLocation}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-medium text-cyan-200 transition-colors"
                  >
                    <MapPin size={12} />
                    <span>{requestingGeo ? "Locating..." : "Allow GPS"}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-white/85">
                    Native Timer & Habit Alerts
                  </p>
                  <p className="text-xs text-white/45">
                    Browser notifications for timers & scheduled check-ins
                  </p>
                </div>
                {notifPermission === "granted" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200">
                    <Bell size={12} />
                    <span>Enabled</span>
                  </span>
                ) : notifPermission === "unsupported" ? (
                  <span className="text-xs text-white/40">Unsupported</span>
                ) : notifPermission === "denied" ? (
                  <span className="text-xs text-amber-300/80">Blocked in browser</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleEnableNotifications}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-medium text-cyan-200 transition-colors"
                  >
                    <Bell size={12} />
                    <span>Enable</span>
                  </button>
                )}
              </div>

              <PWAInstallButton />
            </div>

            <div className="pt-3 border-t border-white/10 text-xs text-white/45 flex items-center justify-between">
              <span>Desktop Shortcut</span>
              <span className="font-mono text-white/70">Hold Spacebar to speak</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
