import { describe, expect, it } from 'vitest';
import { POSITION_PERSONAS, getPositionPersona } from './positionPersonasData';

describe('positionPersonasData', () => {
  it('defines all six stakeholder personas and enables Apple Wallet only for Donors/Volunteers and Beneficiaries', () => {
    expect(POSITION_PERSONAS.map((p) => p.label)).toEqual([
      'Charities',
      'Board Members',
      'Foundations',
      'Corporate',
      'Donors & Volunteers',
      'Beneficiaries',
    ]);
    expect(getPositionPersona('donors_volunteers').hasAppleWallet).toBe(true);
    expect(getPositionPersona('beneficiaries').hasAppleWallet).toBe(true);
    expect(getPositionPersona('staff').hasAppleWallet).toBeUndefined();
    expect(getPositionPersona('foundations').hasAppleWallet).toBeUndefined();
    expect(getPositionPersona('corporate').hasAppleWallet).toBeUndefined();
  });
});
