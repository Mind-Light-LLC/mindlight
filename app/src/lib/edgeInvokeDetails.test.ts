import { describe, expect, it } from 'vitest';
import {
  copyEdgeInvokeDetails,
  getEdgeInvokeDetails,
  setEdgeInvokeDetails,
} from './edgeInvokeDetails';

describe('edgeInvokeDetails', () => {
  it('round-trips the correlation id and copies it to a friendly error', () => {
    const raw = new Error('raw');
    setEdgeInvokeDetails(raw, {
      functionName: 'nonprofit-api',
      status: 500,
      path: '/functions/v1/nonprofit-api',
      correlationId: 'corr-1',
    });
    expect(getEdgeInvokeDetails(raw)?.correlationId).toBe('corr-1');

    const friendly = new Error('friendly');
    copyEdgeInvokeDetails(raw, friendly);
    expect(getEdgeInvokeDetails(friendly)).toEqual({
      functionName: 'nonprofit-api',
      status: 500,
      path: '/functions/v1/nonprofit-api',
      correlationId: 'corr-1',
    });
  });

  it('returns null for a non-error or an untagged error', () => {
    expect(getEdgeInvokeDetails('nope')).toBeNull();
    expect(getEdgeInvokeDetails(new Error('untagged'))).toBeNull();
  });
});
