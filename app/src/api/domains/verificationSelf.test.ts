import { describe, it, expect, vi, beforeEach } from 'vitest';
import { verificationSelfApi } from './verificationSelf';

vi.mock('../client', () => ({
  default: {
    invoke: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as unknown as { invoke: ReturnType<typeof vi.fn> };

/**
 * The action names are the contract with `supabase/functions/nonprofit-api`:
 * `createDomainRouter` dispatches on the `action` string and answers
 * "Unknown action" for anything else, so a typo here is a door that opens on
 * nothing. Pinned verbatim.
 */
describe('verificationSelfApi phone', () => {
  beforeEach(() => vi.clearAllMocks());

  it('linkSessionPhone invokes verify-phone link-session', async () => {
    api.invoke.mockResolvedValueOnce({ data: { verified: true }, error: null });
    await verificationSelfApi.linkSessionPhone();
    expect(api.invoke).toHaveBeenCalledWith('verify-phone', { action: 'link-session' });
  });

  it('never lets the browser name the number to link', async () => {
    api.invoke.mockResolvedValueOnce({ data: { verified: true }, error: null });
    await verificationSelfApi.linkSessionPhone();
    const payload = api.invoke.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(payload)).toEqual(['action']);
  });

  it('sendPhoneCode and checkPhoneCode keep their action names', async () => {
    api.invoke.mockResolvedValue({ data: {}, error: null });
    await verificationSelfApi.sendPhoneCode({ phone: '+15105550134' });
    await verificationSelfApi.checkPhoneCode({ phone: '+15105550134', code: '123456' });
    expect(api.invoke).toHaveBeenNthCalledWith(1, 'verify-phone', {
      action: 'send',
      phone: '+15105550134',
    });
    expect(api.invoke).toHaveBeenNthCalledWith(2, 'verify-phone', {
      action: 'check',
      phone: '+15105550134',
      code: '123456',
    });
  });
});

describe('verificationSelfApi owner door', () => {
  beforeEach(() => vi.clearAllMocks());

  it('startAffiliationVerification invokes nonprofit-api start-affiliation-verification', async () => {
    api.invoke.mockResolvedValueOnce({ data: { success: true }, error: null });
    await verificationSelfApi.startAffiliationVerification({ nonprofitId: 'np-1' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'start-affiliation-verification',
      nonprofitId: 'np-1',
    });
  });

  it('never lets the caller supply the destination address', async () => {
    api.invoke.mockResolvedValueOnce({ data: { success: true }, error: null });
    await verificationSelfApi.startAffiliationVerification({ nonprofitId: 'np-1' });
    const payload = api.invoke.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(['action', 'nonprofitId']);
  });

  it('confirmAffiliationVerification invokes nonprofit-api confirm-affiliation-verification with the code', async () => {
    api.invoke.mockResolvedValueOnce({ data: { success: true }, error: null });
    await verificationSelfApi.confirmAffiliationVerification({
      nonprofitId: 'np-1',
      code: '123456',
    });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'confirm-affiliation-verification',
      nonprofitId: 'np-1',
      code: '123456',
    });
  });
});
