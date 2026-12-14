import { describe, expect, it } from 'vitest';
import { CONNECTORS } from '@config/integrations/catalog';
import {
  RECOMMENDED_CAP,
  connectSignalsFromWorkspace,
  countOpenGrantDeadlines,
  isRecommendableConnector,
  rankConnectors,
  type NonprofitConnectSignals,
} from './rankConnectors';

const keys = (signals: NonprofitConnectSignals, connected: string[] = []) =>
  rankConnectors(signals, CONNECTORS, new Set(connected)).map((row) => row.key);

const reasonFor = (signals: NonprofitConnectSignals, key: string) =>
  rankConnectors(signals, CONNECTORS, new Set()).find((row) => row.key === key)?.reason ?? '';

describe('rankConnectors', () => {
  it('keeps a bank and books floor when the record is empty', () => {
    const ranked = rankConnectors({}, CONNECTORS, new Set());
    expect(ranked.map((row) => row.key)).toEqual(['plaid', 'quickbooks']);
    expect(ranked[0]?.reason).toBe('No bank is connected.');
    expect(ranked[1]?.reason).toBe('No books are connected.');
    expect(ranked.every((row) => !row.reason.includes('\u2014'))).toBe(true);
  });

  it('drops tools that are already connected', () => {
    expect(keys({}, ['plaid'])).toEqual(['quickbooks']);
    expect(keys({}, ['plaid', 'quickbooks'])).toEqual([]);
  });

  it('does not recommend planned or import-only tools', () => {
    for (const spec of CONNECTORS) {
      if (spec.status === 'planned' || spec.connect !== 'sync') {
        expect(isRecommendableConnector(spec)).toBe(false);
      }
    }
    const rich: NonprofitConnectSignals = {
      nteeCode: 'K30',
      programCount: 4,
      openGrantDeadlineCount: 2,
      giftCount: 40,
      revenue: 120_000,
      volunteerCount: 18,
      googleWorkspaceConnected: true,
      recordText: 'Books live in Xero.',
    };
    const ranked = keys(rich);
    expect(ranked).not.toContain('submittable');
    expect(ranked).not.toContain('instrumentl');
    expect(ranked).not.toContain('zeffy');
    expect(ranked).not.toContain('xero');
    expect(ranked).not.toContain('apricot');
    expect(ranked).not.toContain('link2feed');
    expect(ranked).not.toContain('volunteerhub');
    expect(ranked).not.toContain('googledrive');
    expect(ranked).not.toContain('googleforms');
    expect(ranked).not.toContain('spreadsheet');
    expect(ranked.length).toBeLessThanOrEqual(RECOMMENDED_CAP);
  });

  it('uses Financial Edge when the record names it, and QuickBooks when it names Xero', () => {
    expect(keys({ recordText: 'Financial Edge is the ledger.' })).toContain('financialedge');
    expect(keys({ recordText: 'Financial Edge is the ledger.' })).not.toContain('quickbooks');
    expect(reasonFor({ recordText: 'Financial Edge is the ledger.' }, 'financialedge')).toContain(
      'Financial Edge',
    );
    expect(keys({ recordText: 'We keep the books in Xero.' })).toEqual(['plaid', 'quickbooks']);
  });

  it('recommends Bloomerang for a larger org with gifts, and skips a size it does not know', () => {
    const larger = keys({ giftCount: 12, revenue: 2_000_000 });
    expect(larger).toContain('bloomerang');
    expect(reasonFor({ giftCount: 12, revenue: 2_000_000 }, 'bloomerang')).toContain(
      'Gifts are on record',
    );
    expect(keys({ giftCount: 12, operatingScale: 'national' })).toContain('bloomerang');
    expect(keys({ giftCount: 12 })).toEqual(['plaid', 'quickbooks']);
    expect(keys({ giftCount: 12, revenue: 80_000 })).not.toContain('zeffy');
    expect(keys({ giftCount: 12, revenue: 80_000 })).not.toContain('bloomerang');
  });

  it('cites arts NTEE for HubSpot and leaves youth case tools off while they are planned', () => {
    expect(keys({ nteeCode: 'A20' })).toContain('hubspot');
    expect(reasonFor({ nteeCode: 'A20' }, 'hubspot')).toContain('NTEE');
    expect(keys({ nteeCode: 'O50', programCount: 3 })).not.toContain('apricot');
    expect(keys({ nteeCode: 'P20' })).not.toContain('apricot');
  });

  it('stops at eight rows', () => {
    const ranked = rankConnectors(
      {
        nteeCode: 'A20',
        giftCount: 30,
        revenue: 4_000_000,
        operatingScale: 'national',
        openGrantDeadlineCount: 3,
        volunteerCount: 9,
        programCount: 2,
        googleWorkspaceConnected: true,
      },
      CONNECTORS,
      new Set(),
    );
    expect(ranked.length).toBeLessThanOrEqual(RECOMMENDED_CAP);
    expect(new Set(ranked.map((row) => row.key)).size).toBe(ranked.length);
  });
});

describe('connectSignalsFromWorkspace', () => {
  it('reads the org row and does not treat a missing grant date as open', () => {
    const signals = connectSignalsFromWorkspace(
      {
        ntee_code: 'A50',
        annual_revenue: 900_000,
        operating_scale: 'regional',
        programs: [{ name: 'Studio' }],
        grants: [{ deadline: '2026-01-01' }, { deadline: '2026-12-01' }, { name: 'undated' }],
        mission_statement: 'Financial Edge for the fund.',
        google_workspace_connected: true,
      },
      { giftCount: 4, volunteerCount: 0, today: '2026-06-01' },
    );
    expect(signals.nteeCode).toBe('A50');
    expect(signals.revenue).toBe(900_000);
    expect(signals.programCount).toBe(1);
    expect(signals.openGrantDeadlineCount).toBe(1);
    expect(signals.giftCount).toBe(4);
    expect(signals.volunteerCount).toBe(0);
    expect(signals.googleWorkspaceConnected).toBe(true);
    expect(countOpenGrantDeadlines(null, '2026-06-01')).toBeNull();
  });

  it('leaves unknown fields unset when the workspace payload is absent', () => {
    expect(connectSignalsFromWorkspace(null, {})).toEqual({
      giftCount: undefined,
      volunteerCount: undefined,
    });
  });
});
