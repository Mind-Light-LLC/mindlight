import { describe, expect, it } from 'vitest';
import {
  extractSyncSummaryFacts,
  formatConnectConfirmation,
  hasLiveConnectorData,
  hasSyncSummaryPayload,
  parseOAuthConnectReturn,
  resolveConnectDestination,
  sumNonAmountTotals,
} from './connectConfirmationFormat';

describe('connectConfirmationFormat', () => {
  it('excludes *_amount keys from sumNonAmountTotals and extracts scalar and nested run progress', () => {
    expect(sumNonAmountTotals({ boards: 4, items: 476, donations_amount: 99000, bad: -3 })).toBe(
      480,
    );
    expect(sumNonAmountTotals(null)).toBe(0);

    const scalarFacts = extractSyncSummaryFacts({
      status: 'syncing',
      synced: 120,
      total: 480,
      providerName: 'Monday.com',
    });
    expect(scalarFacts.isQueued).toBe(true);
    expect(scalarFacts.counts).toEqual({ records: 120 });
    expect(scalarFacts.sourceTotals).toEqual({ records: 480 });

    const c = formatConnectConfirmation('monday', {
      status: 'syncing',
      synced: 120,
      total: 480,
    });
    expect(c.status).toBe('queued');
    expect(c.totalSynced).toBe(120);
    expect(c.totalSource).toBe(480);
    expect(c.message).toContain('Porting in background (120 / 480 records, 25%).');
  });

  it('validates live connector payloads, OAuth return params, and destination routing', () => {
    expect(resolveConnectDestination('ramp').modeKey).toBe('financials');
    expect(resolveConnectDestination('monday').modeKey).toBe('donors:directory');
    expect(hasSyncSummaryPayload({ queued: true })).toBe(true);
    expect(hasLiveConnectorData({ connections: [] }, 'monday')).toBe(false);
    expect(hasLiveConnectorData({ connections: [{ provider: 'monday' }] }, 'monday')).toBe(true);
    expect(parseOAuthConnectReturn('?connected=monday&items=75')).toEqual({
      provider: 'monday',
      summary: { synced: { items: 75 } },
    });

    const preview = formatConnectConfirmation('quickbooks', {
      persisted: false,
      persistedRowCount: 0,
      status: 'validated_preview_only',
      synced: 18,
      total: 18,
    });
    expect(preview.status).toBe('empty');
    expect(preview.totalSynced).toBe(0);
    expect(preview.message).toContain(
      'QuickBooks export validated against the canonical schema (preview only, no rows written yet).',
    );
    expect(preview.message).not.toMatch(/Committed to canonical record|Synced 18/i);
  });
});
