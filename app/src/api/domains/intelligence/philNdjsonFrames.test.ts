import { describe, expect, it } from 'vitest';

import {
  isPhilBlockDeltaFrame,
  isPhilBlockEndFrame,
  isPhilBlockStartFrame,
  isPhilModelDeltaFrame,
  isPhilModelUpdateFrame,
  isPhilProgressFrame,
} from './philNdjsonFrames';

/**
 * Client guards for the v3 NDJSON streaming frames. Each guard is a never-throw
 * structural narrow over `unknown`: it accepts a well-formed frame and rejects a
 * malformed payload, the wrong `type`, and a non-object. These are the consume-side
 * gates a renderer narrows with; the byte-for-byte parity with the Edge canonical is
 * proven separately by the Deno `philv3-ndjson-frames-mirror.test.ts`.
 */

describe('isPhilModelDeltaFrame', () => {
  it('accepts a well-formed model_delta frame', () => {
    expect(isPhilModelDeltaFrame({ v: 1, type: 'model_delta', payload: { delta: 'hi' } })).toBe(
      true,
    );
  });

  it('rejects a wrong type, a missing / non-string delta, and a non-object', () => {
    expect(isPhilModelDeltaFrame({ type: 'block_delta', payload: { delta: 'hi' } })).toBe(false);
    expect(isPhilModelDeltaFrame({ type: 'model_delta', payload: {} })).toBe(false);
    expect(isPhilModelDeltaFrame({ type: 'model_delta', payload: { delta: 7 } })).toBe(false);
    expect(isPhilModelDeltaFrame({ type: 'model_delta' })).toBe(false);
    expect(isPhilModelDeltaFrame(null)).toBe(false);
    expect(isPhilModelDeltaFrame([])).toBe(false);
  });
});

describe('isPhilBlockStartFrame', () => {
  it('accepts a well-formed block_start frame carrying index + kind', () => {
    expect(
      isPhilBlockStartFrame({ v: 1, type: 'block_start', payload: { index: 0, kind: 'prose' } }),
    ).toBe(true);
    // The streaming-only kinds the union now carries are accepted structurally.
    expect(
      isPhilBlockStartFrame({
        v: 1,
        type: 'block_start',
        payload: { index: 2, kind: 'document' },
      }),
    ).toBe(true);
  });

  it('rejects a wrong type, a non-number index, a non-string kind, and a non-object', () => {
    expect(isPhilBlockStartFrame({ type: 'block_end', payload: { index: 0, kind: 'prose' } })).toBe(
      false,
    );
    expect(
      isPhilBlockStartFrame({ type: 'block_start', payload: { index: '0', kind: 'prose' } }),
    ).toBe(false);
    expect(isPhilBlockStartFrame({ type: 'block_start', payload: { index: 0 } })).toBe(false);
    expect(isPhilBlockStartFrame({ type: 'block_start', payload: { index: 0, kind: 9 } })).toBe(
      false,
    );
    expect(isPhilBlockStartFrame({ type: 'block_start' })).toBe(false);
    expect(isPhilBlockStartFrame(undefined)).toBe(false);
  });
});

describe('isPhilBlockDeltaFrame', () => {
  it('accepts a well-formed block_delta frame carrying index + delta', () => {
    expect(
      isPhilBlockDeltaFrame({ v: 1, type: 'block_delta', payload: { index: 1, delta: 'x' } }),
    ).toBe(true);
  });

  it('rejects a wrong type, a non-number index, a non-string delta, and a non-object', () => {
    expect(isPhilBlockDeltaFrame({ type: 'block_start', payload: { index: 1, delta: 'x' } })).toBe(
      false,
    );
    expect(isPhilBlockDeltaFrame({ type: 'block_delta', payload: { index: 1 } })).toBe(false);
    expect(
      isPhilBlockDeltaFrame({ type: 'block_delta', payload: { index: '1', delta: 'x' } }),
    ).toBe(false);
    expect(isPhilBlockDeltaFrame({ type: 'block_delta', payload: { index: 1, delta: 5 } })).toBe(
      false,
    );
    expect(isPhilBlockDeltaFrame('nope')).toBe(false);
  });
});

describe('isPhilBlockEndFrame', () => {
  it('accepts a well-formed block_end frame carrying index', () => {
    expect(isPhilBlockEndFrame({ v: 1, type: 'block_end', payload: { index: 3 } })).toBe(true);
  });

  it('rejects a wrong type, a non-number index, and a non-object', () => {
    expect(isPhilBlockEndFrame({ type: 'block_delta', payload: { index: 3 } })).toBe(false);
    expect(isPhilBlockEndFrame({ type: 'block_end', payload: {} })).toBe(false);
    expect(isPhilBlockEndFrame({ type: 'block_end', payload: { index: null } })).toBe(false);
    expect(isPhilBlockEndFrame(42)).toBe(false);
  });
});

describe('frame guards are mutually exclusive on the discriminant', () => {
  it('a progress frame is not a model_delta / block frame, and vice versa', () => {
    const progress = { type: 'tool_start', payload: {} };
    expect(isPhilProgressFrame(progress)).toBe(true);
    expect(isPhilModelDeltaFrame(progress)).toBe(false);
    expect(isPhilBlockStartFrame(progress)).toBe(false);

    const modelDelta = { v: 1, type: 'model_delta', payload: { delta: 'hi' } };
    expect(isPhilProgressFrame(modelDelta)).toBe(false);
    expect(isPhilBlockStartFrame(modelDelta)).toBe(false);
  });
});

describe('isPhilModelUpdateFrame', () => {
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
    expect(isPhilProgressFrame(raw)).toBe(true);
    if (!isPhilProgressFrame(raw)) throw new Error('expected progress frame');
    expect(isPhilModelUpdateFrame(raw)).toBe(true);
    if (isPhilModelUpdateFrame(raw)) {
      expect(raw.payload.round).toBe(1);
      expect(raw.payload.text).toBe('Found 4 active grants; checking upcoming obligations next.');
      expect(raw.payload.streaming).toBe(true);
      expect(raw.payload.elapsedMs).toBe(420);
    }
  });

  it('rejects non-model_update frames and malformed payload fields', () => {
    expect(isPhilModelUpdateFrame({ type: 'tool_start', payload: {} })).toBe(false);
    expect(
      isPhilModelUpdateFrame({
        type: 'model_update',
        payload: { round: 'one' },
      }),
    ).toBe(false);
    expect(
      isPhilModelUpdateFrame({
        type: 'model_update',
        payload: { text: 42 },
      }),
    ).toBe(false);
    expect(
      isPhilModelUpdateFrame({
        type: 'model_update',
        payload: { streaming: 'yes' },
      }),
    ).toBe(false);
    expect(
      isPhilModelUpdateFrame({
        type: 'model_update',
        payload: { elapsedMs: Number.NaN },
      }),
    ).toBe(false);
  });
});
