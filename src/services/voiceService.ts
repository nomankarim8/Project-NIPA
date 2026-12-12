export interface AudioMetrics {
  level: number;
  bands: number[];
}

const EMPTY_BANDS = new Array<number>(16).fill(0);

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    output[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }

  return output;
}

function encodeWavBase64(chunks: Float32Array[], sampleRate = 16000): string {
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
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private processor: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private isStopped = false;
  private hasDetectedSpeech = false;
  private listenStartTime = 0;
  private lastSpeechTime = 0;
  private noiseFloor = 0.008;
  private noiseSamples = 0;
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
    this.noiseFloor = 0.008;
    this.noiseSamples = 0;
    this.currentRms = 0;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.audioContext = new AudioContextClass({ sampleRate: 16000 });

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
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
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.7;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    this.processor = this.audioContext.createScriptProcessor(2048, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (this.isStopped) return;

      const raw = e.inputBuffer.getChannelData(0);
      const downsampled = downsampleTo16k(raw, actualSampleRate);
      this.chunks.push(new Float32Array(downsampled));

      let sumSquares = 0;
      for (let i = 0; i < downsampled.length; i++) {
        sumSquares += downsampled[i] * downsampled[i];
      }
      const rms = Math.sqrt(sumSquares / downsampled.length);
      this.currentRms = rms;
      const now = Date.now();

      if (!this.hasDetectedSpeech && now - this.listenStartTime < 300) {
        this.noiseSamples++;
        this.noiseFloor =
          this.noiseFloor + (rms - this.noiseFloor) / this.noiseSamples;
      }

      const speechThreshold = Math.min(0.06, Math.max(0.015, this.noiseFloor * 2.8));

      if (rms > speechThreshold) {
        this.hasDetectedSpeech = true;
        this.lastSpeechTime = now;
      } else if (this.hasDetectedSpeech && now - this.lastSpeechTime >= this.silenceTimeoutMs) {
        this.finish(false);
        return;
      }

      if (!this.hasDetectedSpeech && now - this.listenStartTime >= 10000) {
        this.finish(false);
      } else if (now - this.listenStartTime >= 45000) {
        this.finish(true);
      }
    };

    this.source.connect(this.analyser);
    this.analyser.connect(this.processor);
    this.processor.connect(this.audioContext.destination);
  }

  finish(forceSend = true) {
    if (this.isStopped) return;
    this.isStopped = true;

    const capturedChunks = this.chunks;
    const totalSamples = capturedChunks.reduce((acc, c) => acc + c.length, 0);
    const hasEnoughAudio = totalSamples >= 4800;
    const shouldProcess = hasEnoughAudio && (this.hasDetectedSpeech || forceSend);

    this.cleanup();

    if (!shouldProcess) {
      this.onNoSpeech();
      return;
    }

    const wavBase64 = encodeWavBase64(capturedChunks, 16000);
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
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
      this.freqBuffer = null;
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
