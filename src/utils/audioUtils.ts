import type { AudioMetrics } from "../services/voiceService";

const EMPTY_BANDS = new Array<number>(16).fill(0);

let activeAnalyser: AnalyserNode | null = null;
let activeFreqBuffer: Uint8Array<ArrayBuffer> | null = null;
let activeStopHandler: (() => void) | null = null;

export function getPlaybackAudioMetrics(): AudioMetrics {
  if (!activeAnalyser || !activeFreqBuffer) {
    return { level: 0, bands: EMPTY_BANDS };
  }
  activeAnalyser.getByteFrequencyData(activeFreqBuffer);
  const bands = new Array<number>(16);
  const step = Math.max(1, Math.floor(activeFreqBuffer.length / 16));
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    const val = activeFreqBuffer[Math.min(i * step, activeFreqBuffer.length - 1)] / 255;
    bands[i] = val;
    sum += val;
  }
  return {
    level: Math.min(1, (sum / 16) * 1.4),
    bands,
  };
}

export function stopCurrentAudio(): void {
  if (activeStopHandler) {
    const handler = activeStopHandler;
    activeStopHandler = null;
    handler();
  }
  activeAnalyser = null;
  activeFreqBuffer = null;
}

export class StreamingPcmPlayer {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private nextPlayTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private leftoverByte: number | null = null;
  private isStopped = false;
  private isEnded = false;
  private idleResolvers: (() => void)[] = [];

  constructor() {
    stopCurrentAudio();
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    this.audioCtx = new AudioContextClass({ sampleRate: 24000 });
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.72;
    this.analyser.connect(this.audioCtx.destination);
    this.nextPlayTime = this.audioCtx.currentTime;

    activeAnalyser = this.analyser;
    activeFreqBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    activeStopHandler = () => this.stop();
  }

  async ensureResumed(): Promise<void> {
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      await this.audioCtx.resume().catch(() => {});
    }
  }

  enqueueBase64Pcm(base64Data: string): void {
    if (this.isStopped || !this.audioCtx || !this.analyser) return;

    const binaryString = atob(base64Data);
    const rawLen = binaryString.length;
    if (rawLen === 0) return;

    const extra = this.leftoverByte !== null ? 1 : 0;
    const totalBytes = rawLen + extra;
    const usableBytes = totalBytes - (totalBytes % 2);
    const combined = new Uint8Array(usableBytes);

    let writeIdx = 0;
    if (this.leftoverByte !== null && usableBytes > 0) {
      combined[0] = this.leftoverByte;
      writeIdx = 1;
      this.leftoverByte = null;
    }

    const copyCount = usableBytes - writeIdx;
    for (let i = 0; i < copyCount; i++) {
      combined[writeIdx + i] = binaryString.charCodeAt(i);
    }

    if (totalBytes % 2 === 1) {
      this.leftoverByte = binaryString.charCodeAt(rawLen - 1);
    }

    if (usableBytes < 2) return;

    const sampleCount = usableBytes / 2;
    const view = new DataView(combined.buffer);
    const audioBuffer = this.audioCtx.createBuffer(1, sampleCount, 24000);
    const channelData = audioBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channelData[i] = view.getInt16(i * 2, true) / 32768.0;
    }

    const source = this.audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.analyser);

    const now = this.audioCtx.currentTime;
    if (this.nextPlayTime < now + 0.015) {
      this.nextPlayTime = now + 0.015;
    }

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.isEnded && this.activeSources.size === 0) {
        this.cleanupAfterFinish();
      }
    };

    source.start(this.nextPlayTime);
    this.nextPlayTime += audioBuffer.duration;
  }

  markFinished(): Promise<void> {
    this.isEnded = true;
    if (this.isStopped || this.activeSources.size === 0) {
      this.cleanupAfterFinish();
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  private cleanupAfterFinish() {
    if (activeAnalyser === this.analyser) {
      activeAnalyser = null;
      activeFreqBuffer = null;
      activeStopHandler = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    const resolvers = this.idleResolvers;
    this.idleResolvers = [];
    for (const resolve of resolvers) {
      resolve();
    }
  }

  stop(): void {
    if (this.isStopped) return;
    this.isStopped = true;
    this.isEnded = true;
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    this.activeSources.clear();
    this.cleanupAfterFinish();
  }
}

export async function playPCM(base64Data: string): Promise<void> {
  stopCurrentAudio();

  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const audioCtx = new AudioContextClass({ sampleRate: 24000 });
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.72;
    analyser.connect(audioCtx.destination);

    activeAnalyser = analyser;
    activeFreqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    const isWav =
      len >= 44 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;

    let audioBuffer: AudioBuffer;
    if (isWav) {
      audioBuffer = await audioCtx.decodeAudioData(bytes.buffer.slice(0));
    } else {
      const sampleCount = Math.floor(bytes.byteLength / 2);
      const buffer = new Int16Array(bytes.buffer, 0, sampleCount);
      audioBuffer = audioCtx.createBuffer(1, buffer.length, 24000);
      const channelData = audioBuffer.getChannelData(0);
      for (let i = 0; i < buffer.length; i++) {
        channelData[i] = buffer[i] / 32768.0;
      }
    }

    if (activeAnalyser !== analyser) {
      audioCtx.close().catch(() => {});
      return;
    }

    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(analyser);

    return new Promise<void>((resolve) => {
      const finish = () => {
        if (activeAnalyser === analyser) {
          activeAnalyser = null;
          activeFreqBuffer = null;
          activeStopHandler = null;
        }
        audioCtx.close().catch(() => {});
        resolve();
      };

      activeStopHandler = () => {
        try {
          source.onended = null;
          source.stop();
        } catch {
          // Ignore
        }
        finish();
      };

      source.onended = finish;
      source.start();
    });
  } catch (error) {
    console.error("Error playing audio:", error);
    stopCurrentAudio();
  }
}

export function playSoundEffect(
  type: "listen" | "send" | "ready" | "alarm",
  enabled = true
): void {
  if (!enabled) return;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    if (type === "alarm") {
      const notes = [880, 1174.66, 880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        const start = now + idx * 0.18;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.16);
        if (idx === notes.length - 1) {
          osc.onended = () => ctx.close().catch(() => {});
        }
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "listen") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "send") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.1);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay restrictions
  }
}
