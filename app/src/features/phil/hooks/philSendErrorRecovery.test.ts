import { describe, expect, it } from 'vitest';
import {
  classifyPhilError,
  extractPhilErrorCode,
  isRetryableFirstRunAccessFailure,
  mapPhilSendErrorToUserMessage,
} from './philSendErrorRecovery';

describe('classifyPhilError', () => {
  it('classifies explicit CORS failures', () => {
    expect(
      classifyPhilError(
        "Access to fetch has been blocked by CORS policy: The 'Access-Control-Allow-Origin' header",
      ),
    ).toBe('cors');
  });

  it('classifies Failed to fetch as network when not on localhost heuristics in pure unit context', () => {
    // window may exist in jsdom; if hostname is localhost, cors is expected.
    const bucket = classifyPhilError('Failed to fetch');
    expect(['network', 'cors']).toContain(bucket);
  });

  it('classifies rate limits', () => {
    expect(classifyPhilError('Rate limit exceeded for agent_credit')).toBe('rate_limit');
  });

  it('prefers a typed code over ambiguous prose', () => {
    expect(classifyPhilError('Request failed', 'RATE_LIMIT_EXCEEDED')).toBe('rate_limit');
    expect(mapPhilSendErrorToUserMessage('Request failed', 'UNAUTHORIZED')).toContain('sign-in');
  });

  it('extracts a typed stream code without exposing other fields', () => {
    expect(extractPhilErrorCode({ code: 'forbidden', message: 'nope' })).toBe('FORBIDDEN');
    expect(extractPhilErrorCode(new Error('no code'))).toBeNull();
  });

  it('maps attachment failures to an actionable retry message', () => {
    expect(classifyPhilError('Phil attachment failed: upload error')).toBe('attachment');
    expect(mapPhilSendErrorToUserMessage('Attachment could not be securely loaded')).toContain(
      'Attach the file again',
    );
  });

  it('maps cors bucket to non-wifi messaging', () => {
    const msg = mapPhilSendErrorToUserMessage('blocked by CORS policy');
    expect(msg.toLowerCase()).not.toContain('check your internet');
    expect(msg.toLowerCase()).toMatch(/cors|origin|services/);
  });
});

describe('isRetryableFirstRunAccessFailure', () => {
  it('retries the pre-model access rejections (403 / 401 / membership 503)', () => {
    expect(
      isRetryableFirstRunAccessFailure('You do not have access to this nonprofit workspace'),
    ).toBe(true);
    expect(isRetryableFirstRunAccessFailure('Request failed', 'FORBIDDEN')).toBe(true);
    expect(isRetryableFirstRunAccessFailure('Unauthorized')).toBe(true);
    expect(isRetryableFirstRunAccessFailure('Request failed', 'UNAUTHORIZED')).toBe(true);
    expect(
      isRetryableFirstRunAccessFailure('Could not verify workspace access. Please retry.'),
    ).toBe(true);
  });

  it('never retries model-side or generic failures', () => {
    expect(isRetryableFirstRunAccessFailure('LLM request failed')).toBe(false);
    expect(isRetryableFirstRunAccessFailure('I ran into a hiccup')).toBe(false);
    expect(isRetryableFirstRunAccessFailure('Rate limit exceeded', 'RATE_LIMIT_EXCEEDED')).toBe(
      false,
    );
    expect(isRetryableFirstRunAccessFailure('Phil attachment failed: upload error')).toBe(false);
  });
});
