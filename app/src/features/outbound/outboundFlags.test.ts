import { afterEach, describe, expect, it, vi } from 'vitest';

import { isOutboundApprovalEnabled } from './outboundFlags';

describe('isOutboundApprovalEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults ON when the variable is unset: the approval surface is the loop proof', () => {
    expect(isOutboundApprovalEnabled()).toBe(true);
  });

  it('stays on for "1"', () => {
    vi.stubEnv('VITE_OUTBOUND_APPROVAL', '1');
    expect(isOutboundApprovalEnabled()).toBe(true);
  });

  it('hides only on the literal "0"', () => {
    vi.stubEnv('VITE_OUTBOUND_APPROVAL', '0');
    expect(isOutboundApprovalEnabled()).toBe(false);
  });

  it('any other value leaves it on', () => {
    vi.stubEnv('VITE_OUTBOUND_APPROVAL', 'false');
    expect(isOutboundApprovalEnabled()).toBe(true);
  });
});
