import { describe, expect, it, vi, beforeEach } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: { rpc },
}));

import { parsePhilTrainingConsentWrite, savePhilTrainingConsent } from './philTrainingConsent';

describe('parsePhilTrainingConsentWrite', () => {
  it('reads the enabled bit and the deletion count', () => {
    expect(
      parsePhilTrainingConsentWrite({ enabled: false, preferences_deleted: 4, nonprofit_id: 'np' }),
    ).toEqual({ enabled: false, preferencesDeleted: 4 });
  });

  it('refuses a payload that is not the function result', () => {
    expect(() => parsePhilTrainingConsentWrite(null)).toThrow(/did not return a result/);
    expect(() => parsePhilTrainingConsentWrite({ enabled: 'true' })).toThrow(/enabled flag/);
  });
});

describe('savePhilTrainingConsent', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('writes the flag through the leadership RPC', async () => {
    rpc.mockResolvedValue({
      data: { enabled: true, preferences_deleted: 0 },
      error: null,
    });
    await expect(savePhilTrainingConsent('np-1', true)).resolves.toEqual({
      enabled: true,
      preferencesDeleted: 0,
    });
    expect(rpc).toHaveBeenCalledWith('set_phil_training_consent', {
      p_nonprofit_id: 'np-1',
      p_enabled: true,
    });
  });

  it('does not treat an RPC error as a saved off switch', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('42501') });
    await expect(savePhilTrainingConsent('np-1', false)).rejects.toThrow(/42501/);
  });
});
