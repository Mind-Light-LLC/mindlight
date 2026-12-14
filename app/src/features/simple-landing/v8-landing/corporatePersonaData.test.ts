import { describe, expect, it } from 'vitest';
import { BENEFICIARIES_PERSONA, CORPORATE_PERSONA } from './corporatePersonaData';

describe('corporatePersonaData', () => {
  it('defines conversational threads for Corporate and Beneficiaries with Apple Wallet on Beneficiaries only', () => {
    expect(CORPORATE_PERSONA.key).toBe('corporate');
    expect(CORPORATE_PERSONA.hasAppleWallet).toBeUndefined();
    expect(CORPORATE_PERSONA.messages.length).toBeGreaterThanOrEqual(4);

    expect(BENEFICIARIES_PERSONA.key).toBe('beneficiaries');
    expect(BENEFICIARIES_PERSONA.hasAppleWallet).toBe(true);
    expect(BENEFICIARIES_PERSONA.messages.some((m) => m.kind === 'wallet-pass')).toBe(true);
  });
});
