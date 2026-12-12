import { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
}

export default function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { canInstall, isInstalled, isIOS, hasNativePrompt, promptInstall } =
    usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled || !canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
    } else if (isIOS) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? "inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 transition-colors border border-cyan-400/35 text-xs font-medium text-cyan-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            : "w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-medium text-cyan-200 transition-colors"
        }
        title="Install Nipa App"
      >
        <Download size={14} className="shrink-0" />
        <span>{compact ? "Install" : "Install Nipa App"}</span>
      </button>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-sm rounded-2xl bg-[#0a0f16] border border-white/15 p-5 shadow-2xl space-y-3 text-white">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Install Nipa on iOS</h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
                aria-label="Close install instructions"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-white/75 leading-relaxed">
              Tap the <Share size={13} className="inline mx-0.5 text-cyan-300" />{" "}
              <strong className="text-white">Share</strong> button in Safari&apos;s toolbar, then select{" "}
              <strong className="text-white">Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full py-2 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/40 text-xs font-medium text-cyan-200"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
