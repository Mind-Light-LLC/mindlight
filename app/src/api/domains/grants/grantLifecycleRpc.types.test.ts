import { describe, expect, it } from 'vitest';
import {
  normalizeRpcError,
  parseApplicationSnapshot,
  parseAwardReceiptPayload,
  parseMilestoneSnapshot,
  parseSubmitReceiptPayload,
  readNullableNum,
} from './grantLifecycleRpc.types';

describe('grantLifecycleRpc.types parsers', () => {
  it('reads finite numbers and numeric strings while rejecting malformed values', () => {
    expect(readNullableNum(42)).toBe(42);
    expect(readNullableNum('1500.50')).toBe(1500.5);
    expect(readNullableNum('')).toBeNull();
    expect(readNullableNum('not-a-number')).toBeNull();
  });

  it('normalizes Error instances, message objects, and fallbacks', () => {
    expect(normalizeRpcError(new Error('Boom'), 'Fallback')).toEqual({ message: 'Boom' });
    expect(normalizeRpcError({ message: '  Denied  ' }, 'Fallback')).toEqual({ message: 'Denied' });
    expect(normalizeRpcError(null, 'Fallback')).toEqual({ message: 'Fallback' });
  });

  it('rejects incomplete application, milestone, submit, and award payloads', () => {
    expect(parseApplicationSnapshot(null)).toBeNull();
    expect(parseApplicationSnapshot({ id: 'app-1' })).toBeNull();
    expect(parseMilestoneSnapshot({ id: 'ms-1', application_id: 'app-1' })).toBeNull();
    expect(parseSubmitReceiptPayload(null)).toBeNull();
    expect(parseAwardReceiptPayload(null, 'org-1')).toBeNull();
  });
});
