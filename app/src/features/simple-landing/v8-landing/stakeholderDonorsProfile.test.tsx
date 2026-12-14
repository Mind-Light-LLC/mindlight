import { describe, expect, it } from 'vitest';
import { buildDonorsVolunteersProfile } from './stakeholderDonorsProfile';

describe('buildDonorsVolunteersProfile', () => {
  it('builds a full 5-card Donors & Volunteers workspace with Apple Wallet and verified hours', () => {
    const profile = buildDonorsVolunteersProfile();
    expect(profile.rooms[0].modules).toHaveLength(5);
    expect(profile.rooms[0].modules[0].card.title).toBe('My Giving & Tax Receipts');
    expect(profile.rooms[0].modules[3].card.title).toBe('Apple Wallet Pass');
  });
});
