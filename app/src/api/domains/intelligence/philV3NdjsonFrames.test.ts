import { describe, expect, it } from 'vitest';

import {
  isPhilV3BlockDeltaFrame,
  isPhilV3BlockEndFrame,
  isPhilV3BlockStartFrame,
  isPhilV3ModelDeltaFrame,
  isPhilV3ModelUpdateFrame,
  isPhilV3ProgressFrame,
} from './philV3NdjsonFrames';

/**
 * Client guards for the v3 NDJSON streaming frames. Each guard is a never-throw
 * structural narrow over `unknown`: it accepts a well-formed frame and rejects a
 * malformed payload, the wrong `type`, and a non-object. These are the consume-side
 * gates a renderer narrows with; the byte-for-byte parity with the Edge canonical is
 * proven separately by the Deno `philv3-ndjson-frames-mirror.test.ts`.
 */

describe('isPhilV3ModelDeltaFrame', () => {
  it('accepts a well-formed model_delta frame', () => {
    expect(isPhilV3ModelDeltaFrame({ v: 1, type: 'model_delta', payload: { delta: 'hi' } })).toBe(
      true,
    );
  });

  it('rejects a wrong type, a missing / non-string delta, and a non-object', () => {
    expect(isPhilV3ModelDeltaFrame({ type: 'block_delta', payload: { delta: 'hi' } })).toBe(false);
    expect(isPhilV3ModelDeltaFrame({ type: 'model_delta', payload: {} })).toBe(false);
    expect(isPhilV3ModelDeltaFrame({ type: 'model_delta', payload: { delta: 7 } })).toBe(false);
    expect(isPhilV3ModelDeltaFrame({ type: 'model_delta' })).toBe(false);
    expect(isPhilV3ModelDeltaFrame(null)).toBe(false);
    expect(isPhilV3ModelDeltaFrame([])).toBe(false);
  });
});

describe('isPhilV3BlockStartFrame', () => {
  it('accepts a well-formed block_start frame carrying index + kind', () => {
    expect(
      isPhilV3BlockStartFrame({ v: 1, type: 'block_start', payload: { index: 0, kind: 'prose' } }),
    ).toBe(true);
    // The streaming-only kinds the union now carries are accepted structurally.
    expect(
      isPhilV3BlockStartFrame({
        v: 1,
        type: 'block_start',
        payload: { index: 2, kind: 'document' },
      }),
    ).toBe(true);
  });

  it('rejects a wrong type, a non-number index, a non-string kind, and a non-object', () => {
    expect(
      isPhilV3BlockStartFrame({ type: 'block_end', payload: { index: 0, kind: 'prose' } }),
    ).toBe(false);
    expect(
      isPhilV3BlockStartFrame({ type: 'block_start', payload: { index: '0', kind: 'prose' } }),
    ).toBe(false);
    expect(isPhilV3BlockStartFrame({ type: 'block_start', payload: { index: 0 } })).toBe(false);
    expect(isPhilV3BlockStartFrame({ type: 'block_start', payload: { index: 0, kind: 9 } })).toBe(
      false,
    );
    expect(isPhilV3BlockStartFrame({ type: 'block_start' })).toBe(false);
    expect(isPhilV3BlockStartFrame(undefined)).toBe(false);
  });
});

describe('isPhilV3BlockDeltaFrame', () => {
  it('accepts a well-formed block_delta frame carrying index + delta', () => {
    expect(
      isPhilV3BlockDeltaFrame({ v: 1, type: 'block_delta', payload: { index: 1, delta: 'x' } }),
    ).toBe(true);
  });

  it('rejects a wrong type, a non-number index, a non-string delta, and a non-object', () => {
    expect(
      isPhilV3BlockDeltaFrame({ type: 'block_start', payload: { index: 1, delta: 'x' } }),
    ).toBe(false);
    expect(isPhilV3BlockDeltaFrame({ type: 'block_delta', payload: { index: 1 } })).toBe(false);
    expect(
      isPhilV3BlockDeltaFrame({ type: 'block_delta', payload: { index: '1', delta: 'x' } }),
    ).toBe(false);
    expect(isPhilV3BlockDeltaFrame({ type: 'block_delta', payload: { index: 1, delta: 5 } })).toBe(
      false,
    );
    expect(isPhilV3BlockDeltaFrame('nope')).toBe(false);
  });
});

describe('isPhilV3BlockEndFrame', () => {
  it('accepts a well-formed block_end frame carrying index', () => {
    expect(isPhilV3BlockEndFrame({ v: 1, type: 'block_end', payload: { index: 3 } })).toBe(true);
  });

  it('rejects a wrong type, a non-number index, and a non-object', () => {
    expect(isPhilV3BlockEndFrame({ type: 'block_delta', payload: { index: 3 } })).toBe(false);
    expect(isPhilV3BlockEndFrame({ type: 'block_end', payload: {} })).toBe(false);
    expect(isPhilV3BlockEndFrame({ type: 'block_end', payload: { index: null } })).toBe(false);
    expect(isPhilV3BlockEndFrame(42)).toBe(false);
  });
});

describe('frame guards are mutually exclusive on the discriminant', () => {
  it('a progress frame is not a model_delta / block frame, and vice versa', () => {
    const progress = { type: 'tool_start', payload: {} };
    expect(isPhilV3ProgressFrame(progress)).toBe(true);
    expect(isPhilV3ModelDeltaFrame(progress)).toBe(false);
    expect(isPhilV3BlockStartFrame(progress)).toBe(false);

    const modelDelta = { v: 1, type: 'model_delta', payload: { delta: 'hi' } };
    expect(isPhilV3ProgressFrame(modelDelta)).toBe(false);
    expect(isPhilV3BlockStartFrame(modelDelta)).toBe(false);
  });
});

describe('isPhilV3ModelUpdateFrame', () => {
  it('accepts model_update as a progress frame and narrows valid payloads', () => {
    const raw: unknown = {
      type: 'model_update',
      correlationId: 'corr-1',
      payload: {
        round: 1,
        text: 'Found 4 active grants; checking upcoming obligations next.',
        streaming: true,
        elapsedMs: 420,
      },
    };
    expect(isPhilV3ProgressFrame(raw)).toBe(true);
    if (!isPhilV3ProgressFrame(raw)) throw new Error('expected progress frame');
    expect(isPhilV3ModelUpdateFrame(raw)).toBe(true);
    if (isPhilV3ModelUpdateFrame(raw)) {
      expect(raw.payload.round).toBe(1);
      expect(raw.payload.text).toBe('Found 4 active grants; checking upcoming obligations next.');
      expect(raw.payload.streaming).toBe(true);
      expect(raw.payload.elapsedMs).toBe(420);
    }
  });

  it('rejects non-model_update frames and malformed payload fields', () => {
    expect(isPhilV3ModelUpdateFrame({ type: 'tool_start', payload: {} })).toBe(false);
    expect(
      isPhilV3ModelUpdateFrame({
        type: 'model_update',
        payload: { round: 'one' },
      }),
    ).toBe(false);
    expect(
      isPhilV3ModelUpdateFrame({
        type: 'model_update',
        payload: { text: 42 },
      }),
    ).toBe(false);
    expect(
      isPhilV3ModelUpdateFrame({
        type: 'model_update',
        payload: { streaming: 'yes' },
      }),
    ).toBe(false);
    expect(
      isPhilV3ModelUpdateFrame({
        type: 'model_update',
        payload: { elapsedMs: Number.NaN },
      }),
    ).toBe(false);
  });
});
