/**
 * Pure model for the Spending-surface Connections card. With the integrations
 * tab deferred from finance nav (founder decision 2026-07-13, see
 * WORKSPACE_DEFERRED_SUB_TABS.financials), this card is the only Plaid /
 * QuickBooks connect surface, so its display logic lives here where it tests
 * without a DOM.
 */

/** Stable DOM anchor so the onboarding CTA can scroll the card into view. */
export const SPENDING_CONNECTIONS_ANCHOR_ID = 'spending-connections';

export type LedgerConnectorKey = 'plaid' | 'quickbooks';

export type ConnectorRowModel = {
  key: LedgerConnectorKey;
  name: string;
  role: string;
  connected: boolean;
  /** Human recency line; null until the connector is connected. */
  lastSyncLabel: string | null;
};

type ConnectorStatusesLike = {
  plaid?: boolean;
  quickbooks?: boolean;
  _lastSyncedAt?: Record<string, unknown>;
};

export function formatSyncRecency(value: unknown, nowMs: number = Date.now()): string | null {
  if (!value || typeof value !== 'string') return null;
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return null;
  const diff = nowMs - ts;
  if (diff < 60_000) return 'Synced just now';
  if (diff < 3_600_000) return `Synced ${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `Synced ${Math.floor(diff / 3_600_000)} hr ago`;
  return `Synced ${new Date(ts).toLocaleDateString()}`;
}

export function buildConnectorRows(input: {
  statuses: ConnectorStatusesLike;
  /** Org-row fallback while the connector status map is still loading. */
  quickbooksFromOrg?: boolean;
  nowMs?: number;
}): ConnectorRowModel[] {
  const now = input.nowMs ?? Date.now();
  const lastSynced = input.statuses._lastSyncedAt ?? {};
  const plaidConnected = Boolean(input.statuses.plaid);
  const quickbooksConnected =
    Boolean(input.statuses.quickbooks) || Boolean(input.quickbooksFromOrg);
  return [
    {
      key: 'plaid',
      name: 'Plaid',
      role: 'Bank accounts',
      connected: plaidConnected,
      lastSyncLabel: plaidConnected
        ? (formatSyncRecency(lastSynced.plaid, now) ?? 'Not synced yet')
        : null,
    },
    {
      key: 'quickbooks',
      name: 'QuickBooks',
      role: 'Books & ledger',
      connected: quickbooksConnected,
      lastSyncLabel: quickbooksConnected
        ? (formatSyncRecency(lastSynced.quickbooks, now) ?? 'Not synced yet')
        : null,
    },
  ];
}

export function connectionsSummary(rows: ConnectorRowModel[]): string {
  const connected = rows.filter((row) => row.connected).length;
  if (connected === 0) return 'Nothing connected yet';
  return `${connected} of ${rows.length} connected`;
}

export type QuickBooksCallbackResult =
  { kind: 'connected'; message: string } | { kind: 'error'; message: string };

/**
 * Reads the qb_connected / qb_error params the QuickBooks OAuth callback
 * appends to returnUrl. The error value arrives double-encoded (matching the
 * legacy QuickBooksConnect handler), so decode defensively.
 */
export function parseQuickBooksCallback(search: string): QuickBooksCallbackResult | null {
  const params = new URLSearchParams(search);
  if (params.get('qb_connected')) {
    const company = params.get('company');
    return { kind: 'connected', message: `Connected to ${company || 'QuickBooks'}.` };
  }
  const error = params.get('qb_error');
  if (error) {
    let message = error;
    try {
      message = decodeURIComponent(error);
    } catch {
      // Malformed escape sequence; surface the raw value.
    }
    return { kind: 'error', message };
  }
  return null;
}
