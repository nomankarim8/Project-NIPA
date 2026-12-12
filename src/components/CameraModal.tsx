import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, RefreshCw, Upload, X } from "lucide-react";
import type { AttachedImage } from "../types";
import { captureVideoFrame } from "../utils/imageUtils";

interface CameraModalProps {
  isOpen: boolean;
  onCapture: (image: AttachedImage) => void;
  onUploadFallback: () => void;
  onClose: () => void;
}

export default function CameraModal({
  isOpen,
  onCapture,
  onUploadFallback,
  onClose,
}: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsReady(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCameraError(null);
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setIsReady(false);

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not supported in this browser.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setIsReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : "Could not access camera. Please allow camera permission or upload an image."
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode, stopStream]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleSnap = () => {
    if (!videoRef.current || !isReady) return;
    const snapped = captureVideoFrame(videoRef.current);
    stopStream();
    onCapture(snapped);
    onClose();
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
            className="fixed inset-0 bg-black/80"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Camera Snap"
            className="relative z-10 w-full max-w-lg bg-[#080d14] border border-white/15 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Camera size={17} className="text-cyan-300" />
                <h2 className="text-base font-semibold tracking-wide text-white">
                  Visual Snap
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) =>
                      prev === "environment" ? "user" : "environment"
                    )
                  }
                  className="p-2 rounded-lg text-white/65 hover:text-white hover:bg-white/5 transition-colors"
                  title="Switch Camera"
                  aria-label="Switch Camera"
                >
                  <RefreshCw size={16} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-lg text-white/65 hover:text-white hover:bg-white/5 transition-colors"
                  aria-label="Close camera"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="relative aspect-[4/3] w-full bg-black flex items-center justify-center">
              {cameraError ? (
                <div className="px-6 text-center space-y-3">
                  <p className="text-sm text-red-200">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onUploadFallback();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-medium"
                  >
                    <Upload size={14} />
                    <span>Upload Image Instead</span>
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {!cameraError && (
              <div className="flex items-center justify-between px-5 py-3.5 border-t border-white/10 bg-[#05090e]">
                <span className="text-xs text-white/50">
                  Camera turns off automatically after capture
                </span>
                <button
                  type="button"
                  onClick={handleSnap}
                  disabled={!isReady}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-black text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera size={16} />
                  <span>Capture Photo</span>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
