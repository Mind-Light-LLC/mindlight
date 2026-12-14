import { describe, expect, it } from 'vitest';
import * as M from './connectorVaultModel';

const sees = Object.assign(
  { contactsCount: 1, donationsCount: 2, donationsTotalAmount: 500, grantsCount: 0 },
  { transactionsCount: 2, mappedFields: { donations: ['amount'] }, unmappedFields: {} },
  { recentSamples: ['a', 'b', 'c', 'd'] },
);
const ITEM = Object.assign(
  { connectorId: 'c1', provider: 'zeffy', authType: 'api_key', status: 'connected' },
  { keyHint: '••••89ab', keyAddedAt: null, keyAddedBy: null, allowedHost: 'api.zeffy.com' },
  { accessScope: 'read_only' as const, syncIntervalMinutes: 15, lastSyncedAt: null },
  { verificationState: 'verified' as const, lastVerifiedAt: null, verificationReason: null },
  { whatPhilSees: sees },
);
const rb = M.resolveOperationalBadge;

describe('connectorVaultModel', () => {
  it('resolves badges, formats values, and builds card view', () => {
    expect(rb(null)).toBeNull();
    expect(rb({ connected: false, status: 'disconnected' })).toBeNull();
    expect(
      rb({ connected: true, status: 'connected', verificationState: 'verified' }),
    ).toMatchObject({ state: 'verified', label: 'Operational' });
    expect(rb({ connected: true, status: 'connected' })).toMatchObject({
      state: 'untested',
      label: 'Unchecked',
    });
    expect(rb({ connected: false, status: 'error', verificationReason: '401' })).toMatchObject({
      state: 'failed',
      detail: '401',
    });
    expect(M.resolveVaultItemBadge(ITEM)).toMatchObject({
      state: 'verified',
      label: 'Operational',
    });
    expect(M.formatVaultTimestamp('2026-08-06T12:00:00Z')).toBe('Aug 6, 2026');
    expect(M.formatVaultTimestamp(null)).toBe('Never');
    expect(M.formatVaultCurrency(12500)).toBe('$12,500');
    const sc = M.formatVaultScopeLine({ accessScope: 'read_only', syncIntervalMinutes: 15 });
    expect(sc).toBe('Read-only · every 15 min');
    expect(M.formatVaultProviderName('neon_crm', new Map())).toBe('Neon Crm');
    expect(M.buildVaultCardView(ITEM, new Map([['zeffy', 'Zeffy']])).samples).toHaveLength(3);
  });
});
