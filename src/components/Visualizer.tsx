import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import type { AudioMetrics } from "../services/voiceService";

type VisualizerState = "idle" | "listening" | "processing" | "speaking";

interface VisualizerProps {
  state: VisualizerState;
  getAudioMetrics?: () => AudioMetrics;
}

export default function Visualizer({ state, getAudioMetrics }: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coreRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  const getRingAnimation = (index: number, reverse: boolean = false) => {
    const baseSpeed =
      state === "listening" ? 4 : state === "processing" ? 1.8 : state === "speaking" ? 2.5 : 18;
    return {
      rotate: reverse ? [-360, 0] : [0, 360],
      transition: { duration: baseSpeed + index * 2.5, repeat: Infinity, ease: "linear" as const },
    };
  };

  const getTheme = () => {
    switch (state) {
      case "listening":
        return {
          color: "rgba(139, 92, 246, 1)",
          rgb: "139, 92, 246",
          glow: "shadow-violet-500/60",
          border: "border-violet-400",
        };
      case "processing":
        return {
          color: "rgba(56, 189, 248, 1)",
          rgb: "56, 189, 248",
          glow: "shadow-sky-400/80",
          border: "border-sky-400",
        };
      case "speaking":
        return {
          color: "rgba(236, 72, 153, 1)",
          rgb: "236, 72, 153",
          glow: "shadow-pink-500/80",
          border: "border-pink-400",
        };
      default:
        return {
          color: "rgba(6, 182, 212, 0.85)",
          rgb: "6, 182, 212",
          glow: "shadow-cyan-500/40",
          border: "border-cyan-500/50",
        };
    }
  };

  const theme = getTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    const spokeCount = 48;
    const smoothedBands = new Float32Array(spokeCount);
    let smoothedLevel = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = Math.min(window.innerWidth, window.innerHeight, 620);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const render = (time: number) => {
      const width = parseFloat(canvas.style.width) || 400;
      const height = parseFloat(canvas.style.height) || 400;
      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = width * 0.24;
      const maxBarLen = width * 0.14;

      ctx.clearRect(0, 0, width, height);

      const isReactive = state === "listening" || state === "speaking";
      const metrics = isReactive && getAudioMetrics ? getAudioMetrics() : null;
      const targetLevel = metrics ? metrics.level : 0;
      smoothedLevel += (targetLevel - smoothedLevel) * 0.22;

      if (coreRef.current) {
        const scale = prefersReducedMotion
          ? 1
          : isReactive
          ? 1 + smoothedLevel * 0.14
          : state === "processing"
          ? 1 + Math.sin(time * 0.006) * 0.025
          : 1 + Math.sin(time * 0.0018) * 0.012;
        coreRef.current.style.transform = `scale(${scale.toFixed(4)})`;
      }

      if (glowRef.current) {
        const opacity = isReactive
          ? 0.16 + smoothedLevel * 0.34
          : state === "processing"
          ? 0.22
          : 0.12;
        glowRef.current.style.opacity = opacity.toFixed(3);
      }

      if (!prefersReducedMotion) {
        for (let i = 0; i < spokeCount; i++) {
          const angle = (i / spokeCount) * Math.PI * 2 - Math.PI / 2;
          let targetVal = 0.04;

          if (metrics && isReactive) {
            const bandIdx = Math.floor((i % (spokeCount / 2)) / (spokeCount / 2 / 16)) % 16;
            const rawBand = metrics.bands[bandIdx] ?? 0;
            targetVal = 0.06 + rawBand * 0.94;
          } else if (state === "processing") {
            targetVal = 0.1 + Math.abs(Math.sin(time * 0.005 + i * 0.35)) * 0.22;
          } else {
            targetVal = 0.04 + Math.sin(time * 0.002 + i * 0.25) * 0.02;
          }

          smoothedBands[i] += (targetVal - smoothedBands[i]) * 0.28;
          const barLen = smoothedBands[i] * maxBarLen;

          const x1 = cx + Math.cos(angle) * baseRadius;
          const y1 = cy + Math.sin(angle) * baseRadius;
          const x2 = cx + Math.cos(angle) * (baseRadius + barLen);
          const y2 = cy + Math.sin(angle) * (baseRadius + barLen);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = `rgba(${theme.rgb}, ${(0.25 + smoothedBands[i] * 0.7).toFixed(2)})`;
          ctx.lineWidth = isReactive ? 2.2 : 1.4;
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [state, getAudioMetrics, theme.rgb]);

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
      <div
        ref={glowRef}
        className={`absolute w-[56%] h-[56%] rounded-full blur-[90px] transition-colors duration-300 ${theme.glow}`}
        style={{ backgroundColor: theme.color, opacity: 0.14 }}
      />

      <canvas ref={canvasRef} className="absolute pointer-events-none" />

      <motion.div
        animate={getRingAnimation(4, false)}
        className={`absolute w-[min(86vw,86vh)] aspect-square rounded-full border border-dashed ${theme.border} opacity-15`}
      />

      <motion.div
        animate={getRingAnimation(3, true)}
        className={`absolute w-[min(74vw,74vh)] aspect-square rounded-full border-2 border-dotted ${theme.border} opacity-25`}
      />

      <motion.div
        animate={getRingAnimation(2, false)}
        className={`absolute w-[min(62vw,62vh)] aspect-square rounded-full border ${theme.border} border-t-transparent border-b-transparent opacity-35`}
      />

      <motion.div
        animate={getRingAnimation(1, true)}
        className={`absolute w-[min(48vw,48vh)] aspect-square rounded-full border border-dashed ${theme.border} opacity-45`}
      />

      <div
        ref={coreRef}
        className={`relative w-[min(32vw,32vh)] min-w-[148px] min-h-[148px] max-w-[240px] max-h-[240px] aspect-square rounded-full border ${theme.border} bg-black/50 backdrop-blur-md flex items-center justify-center transition-colors duration-300`}
        style={{ boxShadow: `0 0 36px ${theme.color}, inset 0 0 24px ${theme.color}` }}
      >
        <div
          className="font-bold tracking-[0.3em] text-xl md:text-3xl text-white select-none"
          style={{ textShadow: `0 0 14px ${theme.color}, 0 0 28px ${theme.color}` }}
        >
          NIPA
        </div>
      </div>
    </div>
  );
}
