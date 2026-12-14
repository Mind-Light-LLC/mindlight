/**
 * Operating Finance (Story A): attribution OS + AP tracking.
 *
 * Optional, connector-gated. Orgs that connect Plaid and/or QuickBooks can
 * opt in. Mind Light attributes and tracks; books and bank remain source of
 * truth. Vendor pay stays mark-paid / match, not platform ACH.
 */

export const OPERATING_FINANCE_STORAGE_PREFIX = 'ml.operatingFinance.enabled.';

/** Connectors that feed the ledger attribution path. */
export const LEDGER_CONNECTOR_KEYS = ['plaid', 'quickbooks'] as const;

export type OperatingFinancePosture = {
  /** Plaid and/or QuickBooks is connected. */
  hasLedgerConnectors: boolean;
  /** Org opted into operating finance for this workspace. */
  optedIn: boolean;
  /** Feature is live: connectors + opt-in. */
  enabled: boolean;
  /** Why enable is blocked or available (honest UI copy). */
  statusReason: string;
};

export type AttributionNeeds = {
  missingProgram: boolean;
  missingCategory: boolean;
  needsAttention: boolean;
};

export type AttributionTxnLike = {
  id?: string | null;
  transaction_type?: string | null;
  program_id?: string | null;
  program_area?: string | null;
  category?: string | null;
  source?: string | null;
  match_kind?: string | null;
  matched_at?: string | null;
  matched_vendor_invoice_id?: string | null;
  matched_recurring_expense_id?: string | null;
  matched_payroll_period_start?: string | null;
};

export const OPERATING_FINANCE_COPY = {
  title: 'Operating finance',
  shortDesc:
    'Attribute bank and books activity to programs and funds. Track vendors; pay stays in your bank or QuickBooks.',
  enableLabel: 'Use operating finance',
  disableLabel: 'Turn off operating finance',
  needsConnector:
    'Connect Plaid (bank) or QuickBooks first. Operating finance attributes those feeds; it does not replace your books.',
  readyToEnable:
    'A ledger connector is live. Turn this on to attribute expenses, track AP, and open fund balances.',
  enabledHelp:
    'Track and attribute only. Mark invoices paid and match bank lines; Mind Light does not send vendor ACH.',
  apHonesty:
    'AP tracking: approve and mark paid here. Actual vendor payment stays in your bank or QuickBooks.',
  inboxEmpty: 'All recent expenses are coded or matched.',
  inboxTitle: 'Inbox',
  inboxUtility:
    'Bank and books expenses missing a program, category, or match to a vendor, overhead line, or payroll period.',
} as const;

/** Tabs unlocked in the finance nav only while operating finance is enabled. */
export const OPERATING_FINANCE_UNLOCK_TAB_IDS = ['funds'] as const;

export function operatingFinanceStorageKey(nonprofitId: string): string {
  return `${OPERATING_FINANCE_STORAGE_PREFIX}${nonprofitId}`;
}

export function readOperatingFinanceOptIn(nonprofitId: string | null | undefined): boolean {
  if (!nonprofitId || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(operatingFinanceStorageKey(nonprofitId)) === '1';
  } catch {
    return false;
  }
}

export function writeOperatingFinanceOptIn(
  nonprofitId: string | null | undefined,
  optedIn: boolean,
): void {
  if (!nonprofitId || typeof window === 'undefined') return;
  try {
    const key = operatingFinanceStorageKey(nonprofitId);
    if (optedIn) window.localStorage.setItem(key, '1');
    else window.localStorage.removeItem(key);
  } catch {
    // Storage may be blocked; UI still reflects in-memory state via the hook.
  }
}

export function hasLedgerConnectors(input: {
  plaidConnected?: boolean | null;
  quickbooksConnected?: boolean | null;
}): boolean {
  return Boolean(input.plaidConnected || input.quickbooksConnected);
}

export function deriveOperatingFinancePosture(input: {
  plaidConnected?: boolean | null;
  quickbooksConnected?: boolean | null;
  optedIn: boolean;
}): OperatingFinancePosture {
  const ledger = hasLedgerConnectors(input);
  // Connecting a ledger IS the opt-in (2026-08-17). The manual enable card sat
  // at the top of Settings > Integrations as a second gate, and because the
  // preference was browser-local it silently re-locked the Spending
  // workplaces on every new device even with live connectors. optedIn is kept
  // in the shape for compatibility but no longer gates anything.
  const enabled = ledger;
  let statusReason: string = OPERATING_FINANCE_COPY.needsConnector;
  if (enabled) statusReason = OPERATING_FINANCE_COPY.enabledHelp;
  return {
    hasLedgerConnectors: ledger,
    optedIn: input.optedIn,
    enabled,
    statusReason,
  };
}

/**
 * Deferred finance tab ids, with operating-finance unlocks applied.
 * Goals stay deferred; funds open only when the feature is enabled.
 */
export function resolveFinancialsDeferredIds(
  baseDeferred: readonly string[],
  operatingFinanceEnabled: boolean,
): string[] {
  if (!operatingFinanceEnabled) return [...baseDeferred];
  const unlock = new Set<string>(OPERATING_FINANCE_UNLOCK_TAB_IDS);
  return baseDeferred.filter((id) => !unlock.has(id));
}

function isMatchedObligation(txn: AttributionTxnLike): boolean {
  return Boolean(
    (txn.match_kind && String(txn.match_kind).trim()) ||
    txn.matched_at ||
    txn.matched_vendor_invoice_id ||
    txn.matched_recurring_expense_id ||
    txn.matched_payroll_period_start,
  );
}

export function classifyAttributionNeeds(txn: AttributionTxnLike): AttributionNeeds {
  const isExpense = (txn.transaction_type ?? 'expense') === 'expense';
  if (!isExpense) {
    return { missingProgram: false, missingCategory: false, needsAttention: false };
  }
  const hasProgram = Boolean(
    (txn.program_id && String(txn.program_id).trim()) ||
    (txn.program_area && String(txn.program_area).trim()),
  );
  const hasCategory = Boolean(txn.category && String(txn.category).trim());
  const missingProgram = !hasProgram;
  const missingCategory = !hasCategory;
  // Match alone clears Inbox; coding alone still clears Inbox.
  const needsAttention = !isMatchedObligation(txn) && (missingProgram || missingCategory);
  return {
    missingProgram,
    missingCategory,
    needsAttention,
  };
}

/** Prefer connector-sourced rows, then any unattributed expense. */
export function selectNeedsAttentionTransactions<T extends AttributionTxnLike>(
  transactions: readonly T[],
  limit = 40,
): T[] {
  const needs = transactions.filter((t) => classifyAttributionNeeds(t).needsAttention);
  const connectorFirst = [...needs].sort((a, b) => {
    const aConn = isConnectorSource(a.source) ? 0 : 1;
    const bConn = isConnectorSource(b.source) ? 0 : 1;
    return aConn - bConn;
  });
  return connectorFirst.slice(0, limit);
}

export function isConnectorSource(source: string | null | undefined): boolean {
  if (!source) return false;
  const s = source.toLowerCase();
  return s === 'plaid' || s === 'quickbooks' || s === 'qb' || s.includes('quickbook');
}
