import { beforeEach, describe, expect, it } from 'vitest';
import { CONNECTORS } from '@config/integrations/catalog';
import {
  BROWSE_TOOLS_LABEL,
  CONNECTED_TOOLS_STORAGE_KEY,
  CONNECT_TOOL_COUNT,
  FILTER_TABS,
  addConnectedTools,
  buildRealSyncedMetrics,
  computePortingProgress,
  filterAndOrderConnectors,
  formatSyncedStatusLine,
  getDefaultSyncDelayMs,
  readConnectedTools,
  recommendationReasons,
  resolveConnectToolView,
  resolveFooterSummary,
  resolvePortalDomain,
  resolveToolActionRoute,
  resolveToolPhase,
} from './connectToolsV8Data';

describe('connectToolsV8Data', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('ranks an empty record to the bank and books floor and uses the real tool count', () => {
    expect(CONNECT_TOOL_COUNT).toBe(CONNECTORS.length);
    expect(FILTER_TABS.find((tab) => tab.id === 'all')?.label).toBe(BROWSE_TOOLS_LABEL);
    expect(BROWSE_TOOLS_LABEL).toBe(`Browse ${CONNECTORS.length} tools`);
    expect(BROWSE_TOOLS_LABEL).not.toContain('80+');
    const list = filterAndOrderConnectors('', 'recommended', new Set());
    expect(list.map((c) => c.key)).toEqual(['plaid', 'quickbooks']);
    expect(recommendationReasons({}, new Set()).get('plaid')).toBe('No bank is connected.');

    const plaidView = resolveConnectToolView(list[0]);
    expect(plaidView.displayName).toBe('Your bank');
    expect(plaidView.subtitle).toBe('Bank accounts, through Plaid');
    expect(plaidView.destination).toBe('Finance');
    const byKey = new Map(CONNECTORS.map((c) => [c.key, c]));
    expect(resolvePortalDomain(byKey.get('salesforce')!)).toBeNull();
    expect(resolvePortalDomain(byKey.get('gusto')!)).toBe('app.gusto.com');
  });

  it('persists connected tools and computes honest footer, metrics, and routing', () => {
    expect(resolveFooterSummary(new Set()).footerText).toBe(
      '0 connected · Read-only, auto-synced every 15 min',
    );
    const saved = addConnectedTools(['Plaid', 'zeffy']);
    expect(saved).toEqual(['plaid', 'zeffy']);
    expect(readConnectedTools()).toEqual(['plaid', 'zeffy']);
    expect(window.localStorage.getItem(CONNECTED_TOOLS_STORAGE_KEY)).toBe('["plaid","zeffy"]');
    expect(resolveFooterSummary(new Set(saved)).footerText).toBe(
      '2 connected · Auto-synced every 15 min',
    );
    expect(buildRealSyncedMetrics({ accounts: 0 })).toEqual([]);
    expect(buildRealSyncedMetrics({ gifts: 1289 })).toEqual([{ value: '1,289', label: 'Gifts' }]);
    expect(formatSyncedStatusLine(null)).toBe('Connected · Initial sync queued');
    const byKey = new Map(CONNECTORS.map((c) => [c.key, c]));
    expect(resolveToolActionRoute(byKey.get('submittable')!, null)).toBe('direct_connect');
    expect(resolveToolActionRoute(byKey.get('monday')!, null)).toBe('direct_connect');
    expect(resolveToolActionRoute(byKey.get('candid')!, null)).toBe('phil_intake');
    expect(resolvePortalDomain(byKey.get('candid')!)).toBe('candid.org');
    expect(getDefaultSyncDelayMs(0)).toBe(0);

    const runningEntry = {
      provider: 'monday',
      status: 'connected',
      connected: true,
      lastSyncedAt: null,
      errorCount: 0,
      warningCount: 0,
      operationalMode: 'api_key_live' as const,
      reauthRequired: false,
      errorMessage: null,
      blockedReason: null,
      syncRunStatus: 'running',
      syncedCounts: { boards: 4, items: 116 },
      sourceTotals: { boards: 4, items: 476, donations_amount: 98500 },
      sliceIndex: 2,
      estimatedSlices: 4,
      quarantinedCount: 1,
    };
    expect(resolveToolPhase(false, runningEntry)).toBe('syncing');
    expect(computePortingProgress(runningEntry)).toEqual({
      totalSynced: 120,
      totalSource: 480,
      pct: 25,
      sliceIndex: 2,
      estimatedSlices: 4,
      quarantinedCount: 1,
    });
  });
});
