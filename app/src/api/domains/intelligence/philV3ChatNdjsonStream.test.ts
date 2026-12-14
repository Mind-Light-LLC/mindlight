import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS,
  PhilStreamError,
  fetchPhilChatNdjsonStream,
} from './philChatNdjsonStream';
import {
  DEFAULT_PHIL_V3_STREAM_CHUNK_IDLE_TIMEOUT_MS,
  PhilV3StreamError,
  fetchPhilV3ChatNdjsonStream,
} from './philV3ChatNdjsonStream';

describe('philV3ChatNdjsonStream bridge aliases', () => {
  it('re-exports identical stream helpers and error constructors from philChatNdjsonStream', () => {
    expect(fetchPhilV3ChatNdjsonStream).toBe(fetchPhilChatNdjsonStream);
    expect(PhilV3StreamError).toBe(PhilStreamError);
    expect(DEFAULT_PHIL_V3_STREAM_CHUNK_IDLE_TIMEOUT_MS).toBe(
      DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS,
    );
  });
});
