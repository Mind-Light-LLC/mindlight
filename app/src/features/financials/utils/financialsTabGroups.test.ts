import { describe, expect, it } from 'vitest';
import {
  WORKSPACE_DEFERRED_SUB_TABS,
  clampActiveSubTab,
  filterDeferredSubTabs,
} from '@config/workspaceDeferredSubTabs';
import {
  DEFAULT_FINANCIALS_TAB,
  FINANCIAL_TAB_GROUPS,
  FINANCIALS_TAB_REQUIRED_TIER,
  RETIRED_FINANCE_TAB_HOMES,
  financeLockBadgeLabel,
} from './financialsTabGroups';

/** What the nav actually shows once the deferred ids are filtered out. */
const visibleChildIds = () =>
  FINANCIAL_TAB_GROUPS.flatMap((g) =>
    g.children
      .map((c) => c.id)
      .filter((id) => !WORKSPACE_DEFERRED_SUB_TABS.financials.includes(id)),
  );

/** The exact tab id set FinancialsView routes on in renderTab(). */
const ROUTED_TAB_IDS = ['overview', 'income', 'spending', 'funds', 'tax'];

const manifestChildIds = () => FINANCIAL_TAB_GROUPS.flatMap((g) => g.children.map((c) => c.id));

describe('FINANCIAL_TAB_GROUPS', () => {
  it('keeps ids unique across groups and children', () => {
    const groupIds = FINANCIAL_TAB_GROUPS.map((g) => g.id);
    const all = [...groupIds, ...manifestChildIds()];
    expect(new Set(all).size).toBe(all.length);
  });

  it('gives every child tab non-empty one-line utility copy', () => {
    for (const group of FINANCIAL_TAB_GROUPS) {
      for (const child of group.children) {
        expect(child.utility.trim(), `tab ${child.id} is missing utility copy`).toBeTruthy();
        expect(child.utility).not.toContain('\n');
        expect(child.utility).not.toMatch(/AI-powered|saves you hours/i);
      }
    }
  });

  it('matches the exact tab id set FinancialsView routes on (drift guard)', () => {
    expect(manifestChildIds().sort()).toEqual([...ROUTED_TAB_IDS].sort());
  });

  // REVERSED 2026-08-25 (R1). This asserted the label was 'Revenue', on the
  // reasoning that "Revenue is what the money coming in is called in every
  // financial statement a nonprofit files". True, and beside the point: the
  // primaries are named for what a director came to do, not for the statement
  // line. Group id still stays 'money' so nav state and deep links survive.
  it('names the money group Money In', () => {
    const money = FINANCIAL_TAB_GROUPS.find((g) => g.id === 'money');
    expect(money?.id).toBe('money');
    expect(money?.label).toBe('Money In');
  });

  it('removes former deferred sub-tabs from the catalog and deferral list', () => {
    const ids = new Set(manifestChildIds());
    for (const removedId of [
      'payouts',
      'receipts',
      'mappings',
      'reports',
      'receivables',
      'goals',
    ]) {
      expect(ids.has(removedId), `removed id ${removedId} is back in manifest`).toBe(false);
    }
    expect(WORKSPACE_DEFERRED_SUB_TABS.financials).toEqual([]);
  });

  it('shows exactly five primaries', () => {
    // The whole point of R1. Fourteen navigable surfaces became five.
    expect(FINANCIAL_TAB_GROUPS.map((g) => g.label)).toEqual([
      'Overview',
      'Money In',
      'Funds',
      'Spending',
      'Reporting',
    ]);
  });

  // TIGHTENED 2026-08-25 (R5). This allowed Reporting one sub-row, because Tax
  // & 990 and Board Reports were still peers. They are segments inside
  // `ReportingWorkplace` now, so NO group has more than one visible child and
  // the nav is five pills with no sub-row anywhere. That is the stronger
  // version of the same claim.
  it('leaves no group with a sub-row', () => {
    const visible = new Set(visibleChildIds());
    const withSubRow = FINANCIAL_TAB_GROUPS.filter(
      (g) => g.children.filter((c) => visible.has(c.id)).length > 1,
    ).map((g) => g.id);
    expect(withSubRow).toEqual([]);
  });

  it('shows exactly one visible child per primary', () => {
    expect(visibleChildIds()).toEqual(['overview', 'income', 'funds', 'spending', 'tax']);
  });

  it('sends every retired tab to a home that is itself visible', () => {
    // A mapping to a hidden target silently degrades to the generic clamp,
    // which lands the visitor on Overview. That is the failure this map exists
    // to prevent, so it must not be reintroduced by deferring a target later.
    const visible = new Set(visibleChildIds());
    for (const [retired, home] of Object.entries(RETIRED_FINANCE_TAB_HOMES)) {
      expect(manifestChildIds(), `${retired} was removed but is back in the nav`).not.toContain(
        retired,
      );
      expect(visible.has(home), `${retired} routes to hidden ${home}`).toBe(true);
    }
  });

  // Slice 0.4c: fund balances were hidden because they were empty without an
  // integration, but the tab has always carried a manual add/delete path, and
  // the restricted split it produces is what makes runway honest.
  it('surfaces Fund Balances so an org can enter restricted money by hand', () => {
    // R1 promoted this out of `accounting` into its own primary, because the
    // restricted split is what makes the Overview runway honest.
    expect(WORKSPACE_DEFERRED_SUB_TABS.financials).not.toContain('funds');
    const funds = FINANCIAL_TAB_GROUPS.find((g) => g.id === 'balances');
    expect(funds?.children.map((c) => c.id)).toContain('funds');
  });

  it('carries NO integrations entry anywhere in the finance catalog', () => {
    // The history, because this id has whiplashed twice already: deferred
    // 2026-07-29, restored the same day, re-deferred 07-30 (deferred = hidden
    // from the nav, entry retained for one-edit re-enable), then REMOVED
    // outright 2026-08-12 on Dishant's word: integrations do not go through
    // the finance tab. The surface is Settings > Integrations, Phil routes
    // `open_integration_connect` to `settings:integrations`, and the connect
    // listener lives in PhilConnectHost at the dashboard frame.
    //
    // This pin is the reversal of the old "KEEPS the catalog entry while
    // deferred" test: absence is now the contract, so a re-added entry fails
    // loudly as a product decision rather than sliding in as a revert.
    for (const group of FINANCIAL_TAB_GROUPS) {
      expect(group.children.map((c) => c.id)).not.toContain('integrations');
    }
    expect(WORKSPACE_DEFERRED_SUB_TABS.financials).not.toContain('integrations');

    // What remains of the operations group is the original point: a finance
    // workspace answers money questions.
    const operations = FINANCIAL_TAB_GROUPS.find((g) => g.id === 'operations');
    expect(operations?.label).toBe('Spending');
    expect(operations?.children.map((c) => c.id)).toEqual(['spending']);
  });
});

describe('FINANCIALS_TAB_REQUIRED_TIER (ungated, founder decision 2026-06-30)', () => {
  it('gates no finance tab: the whole workspace renders bare for every tier', () => {
    expect(Object.keys(FINANCIALS_TAB_REQUIRED_TIER)).toHaveLength(0);
  });

  it('never gates the money tabs: income, payouts, receipts render for every tier', () => {
    expect(FINANCIALS_TAB_REQUIRED_TIER.income).toBeUndefined();
    expect(FINANCIALS_TAB_REQUIRED_TIER.payouts).toBeUndefined();
    expect(FINANCIALS_TAB_REQUIRED_TIER.receipts).toBeUndefined();
  });

  it('leaves every routed tab — including deferred accounting ids — ungated', () => {
    for (const tabId of ROUTED_TAB_IDS) {
      expect(FINANCIALS_TAB_REQUIRED_TIER[tabId], `tab ${tabId} must be ungated`).toBeUndefined();
    }
    for (const deferredId of WORKSPACE_DEFERRED_SUB_TABS.financials) {
      expect(
        FINANCIALS_TAB_REQUIRED_TIER[deferredId],
        `deferred id ${deferredId} must be ungated`,
      ).toBeUndefined();
    }
  });

  it('only carries tier entries for ids that exist in the tab manifest', () => {
    const ids = new Set(manifestChildIds());
    for (const gatedId of Object.keys(FINANCIALS_TAB_REQUIRED_TIER)) {
      expect(ids.has(gatedId), `gated id ${gatedId} missing from manifest`).toBe(true);
    }
  });
});

describe('financeLockBadgeLabel', () => {
  it('uppercases the canonical manifest key', () => {
    expect(financeLockBadgeLabel('pro')).toBe('PRO');
    expect(financeLockBadgeLabel('verified')).toBe('VERIFIED');
  });

  it('resolves through manifest aliases rather than a string literal', () => {
    // Simulates the planned single-paid-tier rename: when the manifest maps the
    // key to a new canonical tier, the badge follows with no copy edits here.
    expect(financeLockBadgeLabel('pro', { aliases: { pro: 'plus' } })).toBe('PLUS');
    expect(financeLockBadgeLabel('verified', { aliases: { verified: 'plus' } })).toBe('PLUS');
  });
});

describe('DEFAULT_FINANCIALS_TAB', () => {
  it('opens Finance on the Overview tab (founder decision 2026-07-20)', () => {
    // Overview is promoted to the first-class front tab, so the workspace
    // lands on a financial overview rather than the Money In donations list.
    expect(DEFAULT_FINANCIALS_TAB).toBe('overview');
  });

  it('makes Overview the first tab so it is the landing surface', () => {
    expect(FINANCIAL_TAB_GROUPS[0]?.children[0]?.id).toBe('overview');
  });
});

describe('statement engine tabs', () => {
  const reporting = FINANCIAL_TAB_GROUPS.find((g) => g.id === 'reporting');

  it('keeps Reporting to the single tax segment; Statements and Receivables are removed from the nav', () => {
    const ids = reporting?.children.map((c) => c.id) ?? [];
    expect(ids).toEqual(['tax']);
  });

  it('does not move the front door', () => {
    // Overview stays the default; adding tabs must not change where the
    // workspace opens or existing deep links resolve differently.
    expect(DEFAULT_FINANCIALS_TAB).toBe('overview');
  });

  it('keeps group ids stable so persisted nav state survives', () => {
    // `accounting` split into `funds` + `reports` in R1. The three older ids
    // are unchanged, which is what keeps persisted nav state working. The
    // ORDER moved on 2026-09-23 (Funds before Spending); ids did not.
    expect(FINANCIAL_TAB_GROUPS.map((g) => g.id)).toEqual([
      'health',
      'money',
      'balances',
      'operations',
      'reporting',
    ]);
  });
});

/**
 * R1's acceptance criterion, as a test: a held deep link to a retired tab
 * resolves to the surface that absorbed it, not to whatever happens to be first
 * in the nav.
 *
 * This lives here rather than beside `clampActiveSubTab` because reaching the
 * finance catalog from `src/config` would be a deep import into a feature.
 */
describe('retired finance deep links', () => {
  const visibleGroups = () =>
    filterDeferredSubTabs([...FINANCIAL_TAB_GROUPS], WORKSPACE_DEFERRED_SUB_TABS.financials);

  it('leaves each of the five visible tabs alone', () => {
    const groups = visibleGroups();
    for (const id of ['overview', 'income', 'funds', 'spending', 'tax']) {
      expect(clampActiveSubTab(id, groups, RETIRED_FINANCE_TAB_HOMES)).toBe(id);
    }
  });

  it('routes a held Board Reports link into the Reporting frame', () => {
    // `reports` became a SEGMENT in R5, so its deep link resolves to the frame
    // that contains it rather than to Overview.
    const groups = visibleGroups();
    expect(clampActiveSubTab('reports', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('tax');
  });

  it('routes every retired id to its stated home', () => {
    const groups = visibleGroups();
    expect(clampActiveSubTab('payouts', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('income');
    expect(clampActiveSubTab('receipts', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('income');
    expect(clampActiveSubTab('mappings', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('income');
    expect(clampActiveSubTab('statements', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('tax');
    expect(clampActiveSubTab('receivables', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('tax');
    expect(clampActiveSubTab('goals', groups, RETIRED_FINANCE_TAB_HOMES)).toBe('overview');
  });

  it('dumps no retired id on Overview except the one that means Overview', () => {
    // The failure this map exists to prevent. Without it every retired link
    // lands on Overview, which is technically not a 404 and useless to someone
    // who bookmarked their payouts.
    const groups = visibleGroups();
    const dumped = Object.keys(RETIRED_FINANCE_TAB_HOMES)
      .map((id) => [id, clampActiveSubTab(id, groups, RETIRED_FINANCE_TAB_HOMES)] as const)
      .filter(([id, to]) => to === 'overview' && id !== 'goals');
    expect(dumped).toEqual([]);
  });
});
