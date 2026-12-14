import { describe, expect, it } from 'vitest';
import {
  SPENDING_CONNECTIONS_ANCHOR_ID,
  buildConnectorRows,
  connectionsSummary,
  formatSyncRecency,
  parseQuickBooksCallback,
} from './spendingConnectionsModel';

const NOW = Date.parse('2026-07-13T12:00:00Z');

describe('formatSyncRecency', () => {
  it('buckets recency into just now / minutes / hours / date', () => {
    expect(formatSyncRecency('2026-07-13T11:59:30Z', NOW)).toBe('Synced just now');
    expect(formatSyncRecency('2026-07-13T11:15:00Z', NOW)).toBe('Synced 45 min ago');
    expect(formatSyncRecency('2026-07-13T07:00:00Z', NOW)).toBe('Synced 5 hr ago');
    expect(formatSyncRecency('2026-07-01T07:00:00Z', NOW)).toMatch(/^Synced /);
  });

  it('returns null for missing or unparseable values', () => {
    expect(formatSyncRecency(null, NOW)).toBeNull();
    expect(formatSyncRecency(undefined, NOW)).toBeNull();
    // Stripe's sentinel in the shared statuses map must not crash the card.
    expect(formatSyncRecency('always', NOW)).toBeNull();
    expect(formatSyncRecency(42, NOW)).toBeNull();
  });
});

describe('buildConnectorRows', () => {
  it('is plaid then quickbooks, disconnected by default with no sync line', () => {
    const rows = buildConnectorRows({ statuses: {}, nowMs: NOW });
    expect(rows.map((r) => r.key)).toEqual(['plaid', 'quickbooks']);
    expect(rows.every((r) => !r.connected)).toBe(true);
    expect(rows.every((r) => r.lastSyncLabel === null)).toBe(true);
  });

  it('reads connection and recency from the integrations status map', () => {
    const rows = buildConnectorRows({
      statuses: {
        plaid: true,
        quickbooks: true,
        _lastSyncedAt: { plaid: '2026-07-13T11:59:50Z', quickbooks: null },
      },
      nowMs: NOW,
    });
    expect(rows[0]).toMatchObject({ connected: true, lastSyncLabel: 'Synced just now' });
    expect(rows[1]).toMatchObject({ connected: true, lastSyncLabel: 'Not synced yet' });
  });

  it('falls back to the org row for QuickBooks while statuses are loading', () => {
    const rows = buildConnectorRows({ statuses: {}, quickbooksFromOrg: true, nowMs: NOW });
    expect(rows[1].connected).toBe(true);
    expect(rows[0].connected).toBe(false);
  });
});

describe('connectionsSummary', () => {
  it('speaks honestly at zero and counts otherwise', () => {
    expect(connectionsSummary(buildConnectorRows({ statuses: {}, nowMs: NOW }))).toBe(
      'Nothing connected yet',
    );
    expect(connectionsSummary(buildConnectorRows({ statuses: { plaid: true }, nowMs: NOW }))).toBe(
      '1 of 2 connected',
    );
  });
});

describe('parseQuickBooksCallback', () => {
  it('reads the success param with and without a company name', () => {
    expect(parseQuickBooksCallback('?qb_connected=1&company=Acme%20Org')).toEqual({
      kind: 'connected',
      message: 'Connected to Acme Org.',
    });
    expect(parseQuickBooksCallback('?qb_connected=1')).toEqual({
      kind: 'connected',
      message: 'Connected to QuickBooks.',
    });
  });

  it('decodes the (double-encoded) error param and survives malformed values', () => {
    expect(parseQuickBooksCallback('?qb_error=Token%2520expired')).toEqual({
      kind: 'error',
      message: 'Token expired',
    });
    expect(parseQuickBooksCallback('?qb_error=%E0%A4%A')).toMatchObject({ kind: 'error' });
  });

  it('returns null when neither param is present', () => {
    expect(parseQuickBooksCallback('')).toBeNull();
    expect(parseQuickBooksCallback('?tab=spending')).toBeNull();
  });
});

describe('SPENDING_CONNECTIONS_ANCHOR_ID', () => {
  it('stays stable — FinancialsView scrolls the onboarding CTA to this id', () => {
    expect(SPENDING_CONNECTIONS_ANCHOR_ID).toBe('spending-connections');
  });
});
