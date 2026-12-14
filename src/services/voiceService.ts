export interface AudioMetrics {
  level: number;
  bands: number[];
}

const EMPTY_BANDS = new Array<number>(16).fill(0);
const TARGET_SAMPLE_RATE = 16000;

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE) return input;
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  // Linear interpolation yields cleaner consonant edges than box averaging
  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[Math.min(idx, input.length - 1)];
    const s1 = input[Math.min(idx + 1, input.length - 1)];
    output[i] = s0 + (s1 - s0) * frac;
  }

  return output;
}

function trimAndNormalizeSpeech(
  chunks: Float32Array[],
  firstSpeechIdx: number,
  lastSpeechIdx: number,
  sampleRate = TARGET_SAMPLE_RATE
): Float32Array[] {
  if (chunks.length === 0) return chunks;

  // Keep ~250ms pre-roll before first speech and ~300ms tail after last speech
  const chunkDurationMs = (chunks[0].length / sampleRate) * 1000 || 64;
  const preRollChunks = Math.max(2, Math.ceil(250 / chunkDurationMs));
  const postRollChunks = Math.max(2, Math.ceil(300 / chunkDurationMs));

  const startIdx =
    firstSpeechIdx >= 0 ? Math.max(0, firstSpeechIdx - preRollChunks) : 0;
  const endIdx =
    lastSpeechIdx >= startIdx
      ? Math.min(chunks.length - 1, lastSpeechIdx + postRollChunks)
      : chunks.length - 1;

  const sliced = chunks.slice(startIdx, endIdx + 1);
  if (sliced.length === 0) return chunks;

  // Compute DC offset & peak amplitude for clean normalization
  let sum = 0;
  let count = 0;
  let peak = 0;
  for (const chunk of sliced) {
    for (let i = 0; i < chunk.length; i++) {
      const v = chunk[i];
      sum += v;
      count++;
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
    }
  }

  const mean = count > 0 ? sum / count : 0;
  const adjustedPeak = Math.max(0.0001, peak - Math.abs(mean) * 0.5);
  // Boost quiet microphones (up to 5.5x) without amplifying pure silence
  const gain =
    adjustedPeak > 0.015 ? Math.min(5.5, Math.max(1.0, 0.78 / adjustedPeak)) : 1.0;

  return sliced.map((chunk) => {
    const out = new Float32Array(chunk.length);
    for (let i = 0; i < chunk.length; i++) {
      let s = (chunk[i] - mean) * gain;
      // Soft knee limiting to prevent digital clipping on sudden plosives
      if (s > 0.92) s = 0.92 + Math.tanh((s - 0.92) * 4) * 0.07;
      else if (s < -0.92) s = -0.92 + Math.tanh((s + 0.92) * 4) * 0.07;
      out[i] = Math.max(-1, Math.min(1, s));
    }
    return out;
  });
}

function encodeWavBase64(chunks: Float32Array[], sampleRate = TARGET_SAMPLE_RATE): string {
  const totalSamples = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const dataSize = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const s = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export class VoiceCaptureSession {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highpassFilter: BiquadFilterNode | null = null;
  private presenceFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentSink: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private isStopped = false;
  private hasDetectedSpeech = false;
  private firstSpeechChunkIdx = -1;
  private lastSpeechChunkIdx = -1;
  private listenStartTime = 0;
  private lastSpeechTime = 0;
  private noiseFloor = 0.006;
  private currentRms = 0;
  private silenceTimeoutMs: number;

  public onAudioReady: (wavBase64: string) => void = () => {};
  public onNoSpeech: () => void = () => {};

  constructor(options?: { silenceTimeoutMs?: number }) {
    this.silenceTimeoutMs = options?.silenceTimeoutMs ?? 1500;
  }

  getAudioMetrics(): AudioMetrics {
    if (!this.analyser || !this.freqBuffer || this.isStopped) {
      return { level: 0, bands: EMPTY_BANDS };
    }
    this.analyser.getByteFrequencyData(this.freqBuffer);
    const bands = new Array<number>(16);
    const step = Math.max(1, Math.floor(this.freqBuffer.length / 16));
    let sum = 0;
    for (let i = 0; i < 16; i++) {
      const val = this.freqBuffer[Math.min(i * step, this.freqBuffer.length - 1)] / 255;
      bands[i] = val;
      sum += val;
    }
    const freqAvg = sum / 16;
    const level = Math.min(1, Math.max(freqAvg, this.currentRms * 5));
    return { level, bands };
  }

  async start(): Promise<void> {
    this.isStopped = false;
    this.chunks = [];
    this.hasDetectedSpeech = false;
    this.firstSpeechChunkIdx = -1;
    this.lastSpeechChunkIdx = -1;
    this.noiseFloor = 0.006;
    this.currentRms = 0;

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new AudioContextClass({ sampleRate: TARGET_SAMPLE_RATE });

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: TARGET_SAMPLE_RATE,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      this.cleanup();
      throw err;
    }

    const actualSampleRate = this.audioContext.sampleRate;
    this.listenStartTime = Date.now();
    this.lastSpeechTime = this.listenStartTime;

    this.source = this.audioContext.createMediaStreamSource(this.mediaStream);

    // Strip sub-85Hz hum/wind rumble before speech detection and recording
    this.highpassFilter = this.audioContext.createBiquadFilter();
    this.highpassFilter.type = "highpass";
    this.highpassFilter.frequency.value = 85;
    this.highpassFilter.Q.value = 0.707;

    // Gentle high-shelf presence lift (+2.5dB above 3kHz) for sharper consonants
    this.presenceFilter = this.audioContext.createBiquadFilter();
    this.presenceFilter.type = "highshelf";
    this.presenceFilter.frequency.value = 3000;
    this.presenceFilter.gain.value = 2.5;

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.7;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    // 1024-frame buffer keeps VAD turnaround crisp (~64ms at 16kHz)
    this.processor = this.audioContext.createScriptProcessor(1024, 1, 1);

    // Route processor through zero-gain sink so microphone audio never echoes to speakers
    this.silentSink = this.audioContext.createGain();
    this.silentSink.gain.value = 0;

    this.processor.onaudioprocess = (e) => {
      if (this.isStopped) return;

      const raw = e.inputBuffer.getChannelData(0);
      const downsampled = downsampleTo16k(raw, actualSampleRate);
      const chunkIndex = this.chunks.length;
      this.chunks.push(new Float32Array(downsampled));

      let sumSquares = 0;
      for (let i = 0; i < downsampled.length; i++) {
        sumSquares += downsampled[i] * downsampled[i];
      }
      const rms = Math.sqrt(sumSquares / downsampled.length);
      this.currentRms = rms;
      const now = Date.now();
      const elapsed = now - this.listenStartTime;

      // Adapt noise floor conservatively only on quiet ambient frames
      if (rms < this.noiseFloor * 1.9) {
        this.noiseFloor = this.noiseFloor * 0.9 + rms * 0.1;
      }

      const startThreshold = Math.min(0.045, Math.max(0.011, this.noiseFloor * 2.5));
      const sustainThreshold = startThreshold * 0.72;

      // Ignore the first 140ms for VAD trigger so the UI start chime doesn't trip speech
      if (elapsed >= 140) {
        const threshold = this.hasDetectedSpeech ? sustainThreshold : startThreshold;
        if (rms > threshold) {
          if (!this.hasDetectedSpeech) {
            this.hasDetectedSpeech = true;
            this.firstSpeechChunkIdx = chunkIndex;
          }
          this.lastSpeechChunkIdx = chunkIndex;
          this.lastSpeechTime = now;
        } else if (
          this.hasDetectedSpeech &&
          now - this.lastSpeechTime >= this.silenceTimeoutMs
        ) {
          this.finish(false);
          return;
        }
      }

      if (!this.hasDetectedSpeech && elapsed >= 10000) {
        this.finish(false);
      } else if (elapsed >= 45000) {
        this.finish(true);
      }
    };

    this.source.connect(this.highpassFilter);
    this.highpassFilter.connect(this.presenceFilter);
    this.presenceFilter.connect(this.analyser);
    this.analyser.connect(this.processor);
    this.processor.connect(this.silentSink);
    this.silentSink.connect(this.audioContext.destination);
  }

  finish(forceSend = true) {
    if (this.isStopped) return;
    this.isStopped = true;

    const capturedChunks = this.chunks;
    const firstIdx = this.firstSpeechChunkIdx;
    const lastIdx = this.lastSpeechChunkIdx;
    const totalSamples = capturedChunks.reduce((acc, c) => acc + c.length, 0);
    const hasEnoughAudio = totalSamples >= 4000;
    const shouldProcess = hasEnoughAudio && (this.hasDetectedSpeech || forceSend);

    this.cleanup();

    if (!shouldProcess) {
      this.onNoSpeech();
      return;
    }

    const conditionedChunks = trimAndNormalizeSpeech(
      capturedChunks,
      firstIdx,
      lastIdx,
      TARGET_SAMPLE_RATE
    );
    const wavBase64 = encodeWavBase64(conditionedChunks, TARGET_SAMPLE_RATE);
    this.onAudioReady(wavBase64);
  }

  cancel() {
    if (this.isStopped) return;
    this.isStopped = true;
    this.cleanup();
  }

  private cleanup() {
    this.currentRms = 0;
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.silentSink) {
      this.silentSink.disconnect();
      this.silentSink = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
      this.freqBuffer = null;
    }
    if (this.presenceFilter) {
      this.presenceFilter.disconnect();
      this.presenceFilter = null;
    }
    if (this.highpassFilter) {
      this.highpassFilter.disconnect();
      this.highpassFilter = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.chunks = [];
  }
}
