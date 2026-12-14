import { Activity, CreditCard, DollarSign, Landmark, Shield, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { TIER_MANIFEST } from '@lib/tierLimits';
import {
  WORKSPACE_DEFERRED_SUB_TABS,
  filterDeferredSubTabs,
  firstVisibleSubTabId,
} from '@config/workspaceDeferredSubTabs';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';

/**
 * Finance money console tab catalog (reshaped 2026-06-10, founder decisions
 * in the workspace-finance-money-console spec).
 *
 * Three primary tabs mirror the money motion that actually exists: donations
 * arriving through direct Stripe Connect charges. The accounting-suite ids
 * stay in the manifest with render cases intact; they are hidden via
 * WORKSPACE_DEFERRED_SUB_TABS and gated per tab when re-enabled.
 *
 * Quiet-surface rule: tabs show data; the one-line `utility` copy renders
 * only inside UtilityTooltip on hover or keyboard focus. Copy is descriptive
 * only: no claim copy, no tier or payment language, no em dashes.
 */

export interface FinancialTabChild {
  id: string;
  label: string;
  icon: LucideIcon;
  utility: string;
}

export interface FinancialTabGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  children: FinancialTabChild[];
}

export const FINANCIAL_TAB_GROUPS: FinancialTabGroup[] = [
  {
    // Overview promoted to a first-class, front tab (founder decision
    // 2026-07-20). Group id 'health' is new (additive) so it never collides
    // with the existing 'overview' child id; the single child renders as one
    // top-level tab (GroupedTabNav hides the sub-row for one-child groups).
    id: 'health',
    label: 'Overview',
    icon: Activity,
    color: FINANCIAL_TAB_ACCENT,
    children: [
      {
        id: 'overview',
        label: 'Overview',
        icon: Activity,
        utility: 'Cash position, runway, and what needs attention at a glance.',
      },
    ],
  },
  {
    // Group id stays 'money' so persisted nav state and deep links survive the
    // rename, exactly as it survived Money -> Revenue before this.
    //
    // R1, 2026-08-25: `payouts`, `receipts` and `mappings` are DEFERRED rather
    // than removed, so this group renders as one Money In pill with no sub-row
    // while every entry stays one edit from coming back. That is the deferral
    // contract the rest of this file already follows; removing the entries
    // outright is the `integrations` treatment, and it is reserved for a
    // decision that the surface does not belong in Finance at all.
    id: 'money',
    label: 'Money In',
    icon: DollarSign,
    color: FINANCIAL_TAB_ACCENT,
    children: [
      {
        // Reuses the historical `income` id so Phil sub-tab persistence and
        // existing deep links keep working (spec Open question 5 default).
        id: 'income',
        label: 'Money In',
        icon: TrendingUp,
        utility: 'Every source of income: donations, grants, pledges, events, and in-kind.',
      },
    ],
  },
  {
    // Funds sits BEFORE Spending (2026-09-23) so the pills follow the money:
    // it arrives (Money In), lands in a fund, then is spent. Same order as the
    // Overview money flow (sources, restrictions, uses). Ids are unchanged, so
    // every deep link and persisted nav state still resolves.
    //
    // Split out of `accounting` 2026-08-25 (R1). Funds is a primary because the
    // restricted split is what makes the Overview runway honest: runway is
    // unrestricted net assets, not total cash. The group id is new; the `funds`
    // child id is unchanged, so `financials:funds` deep links are unaffected.
    //
    // Group id is `balances`, not `funds`: group and child ids share one
    // namespace and the uniqueness pin below catches the collision. Same reason
    // the Overview group is `health` rather than `overview`.
    id: 'balances',
    label: 'Funds',
    icon: Landmark,
    color: FINANCIAL_TAB_ACCENT,
    children: [
      {
        id: 'funds',
        label: 'Funds',
        icon: Landmark,
        utility: 'Restricted and unrestricted balances by fund.',
      },
    ],
  },
  {
    // Group id stays 'operations' so persisted nav state survives the rename.
    // One child, so GroupedTabNav renders it as a single Spending tab with no
    // sub-row. ExpenseTab carries the four segments inside the frame, which is
    // the pattern the other primaries copy.
    id: 'operations',
    label: 'Spending',
    icon: CreditCard,
    color: FINANCIAL_TAB_ACCENT,
    children: [
      {
        id: 'spending',
        label: 'Spending',
        icon: CreditCard,
        utility:
          'Expenses, vendors, and (with operating finance) a needs-attention attribution inbox.',
      },
      // `integrations` was deferred here 2026-07-30 and REMOVED outright
      // 2026-08-12 on Dishant's word: integrations do not go through the
      // finance tab, full stop. The surface lives at Settings > Integrations
      // (renderSettingsPanel), and Phil opens any connect flow by name through
      // PhilConnectHost. Re-adding a finance entry is a product decision, not
      // a revert.
    ],
  },
  {
    // The other half of `accounting`. Named for the output rather than the
    // discipline, because Reporting is the payoff that makes the coding work
    // worth doing.
    //
    // ONE visible child as of R5: the three surfaces became segments inside
    // `ReportingWorkplace`, so no group renders a sub-row and the nav is five
    // pills exactly.
    //
    // Group id is `reporting`, not `reports`, for the same namespace reason as
    // `balances` above: `reports` is already the Board Reports child.
    id: 'reporting',
    label: 'Reporting',
    icon: Shield,
    color: FINANCIAL_TAB_ACCENT,
    children: [
      {
        // The only VISIBLE Reporting child. `ReportingWorkplace` renders Tax &
        // 990, Board Reports and (when a trial balance backs it) Statements as
        // segments behind this one id, so the label names the workplace rather
        // than the first segment.
        id: 'tax',
        label: 'Reporting',
        icon: Shield,
        utility: '990 readiness, board packs, and closed-period statements.',
      },
    ],
  },
];

/**
 * Where a retired finance tab id sends a visitor who still holds its deep link.
 *
 * Without this, `clampActiveSubTab` falls back to the first visible sub-tab, so
 * every retired link would land on Overview: technically not a 404, and useless
 * to someone who bookmarked their payouts.
 *
 * Each target must itself be visible, or the generic clamp takes over.
 */
export const RETIRED_FINANCE_TAB_HOMES: Readonly<Record<string, string>> = {
  payouts: 'income',
  receipts: 'income',
  mappings: 'income',
  // `reports` and `statements` are segments of the Reporting frame now, so
  // their old deep links land on the frame that contains them.
  reports: 'tax',
  // `statements` is no longer a tab (removed 2026-10-08), only a redirect.
  statements: 'tax',
  receivables: 'tax',
  goals: 'overview',
};

/** Manifest tier keys only; ranks come from tier-limits.manifest.json tierRank. */
export type FinanceTabTier = 'pro' | 'verified';

/**
 * Per-tab tier gates. Empty by founder decision 2026-06-30: the financial
 * management workspace is fully ungated, so every tab renders bare for every
 * tier (no lock badges, no FeatureGate paywall). This supersedes the earlier
 * 2026-06-10 `pro` gating on the analytics-grade and deferred accounting tabs.
 *
 * The map and its consumers (FinancialsView `tabLocks` + the `requiredTier`
 * FeatureGate branch) are intentionally kept so a future single-paid-tier
 * rename can re-introduce gates by adding entries here, with no other edits.
 *
 * Score integrity: these gates control feature access only. Nothing here may
 * ever feed a trust or verification score.
 */
export const FINANCIALS_TAB_REQUIRED_TIER: Readonly<Record<string, FinanceTabTier>> = {};

type TierAliasManifest = { aliases: Record<string, string> };

/**
 * Lock badge label for a gated tab, resolved through the tier manifest's
 * alias table rather than a hardcoded plan string, so a canonical tier rename
 * (for example the planned single paid tier) flows through with no copy edits.
 * The manifest parameter exists for tests; production callers use the default.
 */
export function financeLockBadgeLabel(
  tier: FinanceTabTier,
  manifest: TierAliasManifest = TIER_MANIFEST as TierAliasManifest,
): string {
  const canonical = manifest.aliases[tier] ?? tier;
  return canonical.toUpperCase();
}

/** First tab the Finance workspace opens to, derived from the deferred config. */
export const DEFAULT_FINANCIALS_TAB: string =
  firstVisibleSubTabId(
    filterDeferredSubTabs(FINANCIAL_TAB_GROUPS, WORKSPACE_DEFERRED_SUB_TABS.financials),
  ) || 'income';
