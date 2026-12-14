/** PCM16 little-endian audio helpers for Phil sovereign voice (24 kHz mono). */

export const VOICE_PCM_SAMPLE_RATE_HZ = 24_000;
export const VOICE_MAX_PCM_MESSAGE_BYTES = 131_072;

const MAX_SAMPLES_PER_MESSAGE = Math.floor(VOICE_MAX_PCM_MESSAGE_BYTES / 2);

/**
 * Computes root-mean-square amplitude (0..1+) of Float32 mono microphone samples.
 */
export function computePcmRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  let count = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    if (Number.isFinite(sample)) {
      sumSquares += sample * sample;
      count += 1;
    }
  }
  return count > 0 ? Math.sqrt(sumSquares / count) : 0;
}

/**
 * Returns the exact byte length produced by `float32ToPcm16Buffer` so silence
 * frames can allocate a zero-filled `ArrayBuffer` without resampling room hiss.
 */
export function expectedPcm16ByteLength(
  inputLength: number,
  inputSampleRate: number,
  targetSampleRate: number = VOICE_PCM_SAMPLE_RATE_HZ,
): number {
  if (inputSampleRate <= 0 || targetSampleRate <= 0 || inputLength <= 0) return 0;
  const pcmLength =
    inputSampleRate === targetSampleRate
      ? inputLength
      : Math.max(1, Math.floor(inputLength / (inputSampleRate / targetSampleRate)));
  return Math.min(pcmLength, MAX_SAMPLES_PER_MESSAGE) * 2;
}

function clampFloatSampleToInt16(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, Number.isFinite(sample) ? sample : 0));
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
}

function resampleFloat32ToInt16(
  float32: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number,
): Int16Array {
  if (inputSampleRate <= 0 || targetSampleRate <= 0 || float32.length === 0) {
    return new Int16Array(0);
  }
  if (inputSampleRate === targetSampleRate) {
    const pcm = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      pcm[i] = clampFloatSampleToInt16(float32[i]);
    }
    return pcm;
  }
  const ratio = inputSampleRate / targetSampleRate;
  const outLength = Math.max(1, Math.floor(float32.length / ratio));
  const pcm = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcIdx = Math.min(float32.length - 1, Math.floor(i * ratio));
    pcm[i] = clampFloatSampleToInt16(float32[srcIdx]);
  }
  return pcm;
}

function encodeInt16SliceToLeBuffer(
  pcm: Int16Array,
  startSample: number,
  sampleCount: number,
): ArrayBuffer {
  const buf = new ArrayBuffer(sampleCount * 2);
  const view = new DataView(buf);
  for (let i = 0; i < sampleCount; i++) {
    view.setInt16(i * 2, pcm[startSample + i], true);
  }
  return buf;
}

/**
 * Resamples Float32 mono microphone audio to 24 kHz signed 16-bit little-endian
 * PCM in a single `ArrayBuffer` capped at `VOICE_MAX_PCM_MESSAGE_BYTES` (128 KiB).
 */
export function float32ToPcm16Buffer(
  float32: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = VOICE_PCM_SAMPLE_RATE_HZ,
): ArrayBuffer {
  const pcm = resampleFloat32ToInt16(float32, inputSampleRate, targetSampleRate);
  if (pcm.length === 0) return new ArrayBuffer(0);
  const sampleCount = Math.min(pcm.length, MAX_SAMPLES_PER_MESSAGE);
  return encodeInt16SliceToLeBuffer(pcm, 0, sampleCount);
}

/**
 * Splits resampled Float32 mono microphone audio into one or more 24 kHz PCM16
 * little-endian `ArrayBuffer` chunks, each at most `maxMessageBytes` (default 128 KiB).
 */
export function float32ToPcm16Chunks(
  float32: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = VOICE_PCM_SAMPLE_RATE_HZ,
  maxMessageBytes: number = VOICE_MAX_PCM_MESSAGE_BYTES,
): ArrayBuffer[] {
  const pcm = resampleFloat32ToInt16(float32, inputSampleRate, targetSampleRate);
  if (pcm.length === 0) return [];
  const safeMaxBytes = Math.max(2, Math.min(VOICE_MAX_PCM_MESSAGE_BYTES, maxMessageBytes));
  const maxSamples = Math.max(1, Math.floor(safeMaxBytes / 2));
  const chunks: ArrayBuffer[] = [];
  for (let offset = 0; offset < pcm.length; offset += maxSamples) {
    const count = Math.min(maxSamples, pcm.length - offset);
    chunks.push(encodeInt16SliceToLeBuffer(pcm, offset, count));
  }
  return chunks;
}

/**
 * Decodes an incoming binary little-endian PCM16 `ArrayBuffer` frame from Polly.
 */
export function pcm16LeBufferToInt16(buf: ArrayBuffer): Int16Array {
  const sampleCount = Math.floor(buf.byteLength / 2);
  if (sampleCount <= 0) return new Int16Array(0);
  const view = new DataView(buf);
  const out = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true);
  }
  return out;
}

function pcm16ToBase64(pcm: Int16Array): string {
  const u8 = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    binary += String.fromCharCode(...u8.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function float32ToPcm16Base64(
  float32: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = VOICE_PCM_SAMPLE_RATE_HZ,
): string {
  const pcm = resampleFloat32ToInt16(float32, inputSampleRate, targetSampleRate);
  if (pcm.length === 0) return btoa('');
  return pcm16ToBase64(pcm);
}

export function base64ToPcm16Le(b64: string): Int16Array {
  const bin = atob(b64);
  const byteLen = bin.length;
  const sampleCount = Math.floor(byteLen / 2);
  const pcm = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const lo = bin.charCodeAt(i * 2);
    const hi = bin.charCodeAt(i * 2 + 1);
    pcm[i] = (hi << 8) | lo;
  }
  return pcm;
}
