import { describe, expect, it } from 'vitest';
import {
  base64ToPcm16Le,
  computePcmRms,
  expectedPcm16ByteLength,
  float32ToPcm16Base64,
  float32ToPcm16Buffer,
  float32ToPcm16Chunks,
  pcm16LeBufferToInt16,
  VOICE_MAX_PCM_MESSAGE_BYTES,
} from './xaiPcm';

describe('phil-voice.v1 binary PCM16 helpers', () => {
  it('encodes 24 kHz Float32 samples to signed 16-bit little-endian PCM and decodes cleanly', () => {
    const input = new Float32Array([-1, -0.5, 0, 0.5, 1, 1.5, -1.5]);
    const buf = float32ToPcm16Buffer(input, 24_000, 24_000);
    expect(buf.byteLength).toBe(input.length * 2);

    const decoded = pcm16LeBufferToInt16(buf);
    expect(Array.from(decoded)).toEqual([-32768, -16384, 0, 16384, 32767, 32767, -32768]);
  });

  it('downsamples 48 kHz microphone audio to 24 kHz', () => {
    const input = new Float32Array([0.25, 0.25, -0.25, -0.25, 0.5, 0.5, -0.5, -0.5]);
    const buf = float32ToPcm16Buffer(input, 48_000, 24_000);
    expect(buf.byteLength).toBe(8);
    const decoded = pcm16LeBufferToInt16(buf);
    expect(decoded).toHaveLength(4);
    expect(decoded[0]).toBeGreaterThan(8000);
    expect(decoded[1]).toBeLessThan(-8000);
  });

  it('clamps single-frame output to the 128 KiB protocol ceiling and splits oversized inputs in chunks', () => {
    const oversizedSamples = 80_000; // 160,000 bytes > 131,072 byte ceiling
    const input = new Float32Array(oversizedSamples);
    input.fill(0.1);

    const single = float32ToPcm16Buffer(input, 24_000, 24_000);
    expect(single.byteLength).toBe(VOICE_MAX_PCM_MESSAGE_BYTES);

    const chunks = float32ToPcm16Chunks(input, 24_000, 24_000);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].byteLength).toBe(VOICE_MAX_PCM_MESSAGE_BYTES);
    expect(chunks[1].byteLength).toBe(oversizedSamples * 2 - VOICE_MAX_PCM_MESSAGE_BYTES);
  });

  it('handles empty inputs and odd-byte trailing buffers safely', () => {
    expect(float32ToPcm16Buffer(new Float32Array(0), 24_000).byteLength).toBe(0);
    expect(float32ToPcm16Buffer(new Float32Array([0.5]), 0).byteLength).toBe(0);

    const oddBuf = new ArrayBuffer(5);
    const view = new DataView(oddBuf);
    view.setInt16(0, 1234, true);
    view.setInt16(2, -5678, true);
    expect(Array.from(pcm16LeBufferToInt16(oddBuf))).toEqual([1234, -5678]);
  });

  it('retains base64 PCM16 compatibility helpers', () => {
    const b64 = float32ToPcm16Base64(new Float32Array([0, 0.5, -0.5]), 24_000, 24_000);
    const decoded = base64ToPcm16Le(b64);
    expect(decoded).toHaveLength(3);
    expect(decoded[0]).toBe(0);
    expect(decoded[1]).toBe(16384);
    expect(decoded[2]).toBe(-16384);
  });

  it('computes RMS amplitude and expected resampled PCM16 byte lengths accurately', () => {
    expect(computePcmRms(new Float32Array(0))).toBe(0);
    expect(computePcmRms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5, 6);
    expect(computePcmRms(new Float32Array([0.002, -0.002]))).toBeCloseTo(0.002, 6);

    const samples48k = new Float32Array(4096);
    samples48k.fill(0.1);
    expect(expectedPcm16ByteLength(samples48k.length, 48_000, 24_000)).toBe(
      float32ToPcm16Buffer(samples48k, 48_000, 24_000).byteLength,
    );
    expect(expectedPcm16ByteLength(0, 48_000, 24_000)).toBe(0);
  });
});
