import type {
  ConnectorReadinessEntry,
  ConnectorVerificationState,
} from '@api/domains/integrations';
import type { ConnectorVaultItem } from '@api/domains/connectorVaultApi';
import { isVerifiedConnected } from './connectToolsV8Data';

type VS = ConnectorVerificationState;
type Sym = '✓' | '!' | '○';
type Lbl = 'Operational' | 'Not operational' | 'Unchecked';
export type OperationalBadgeModel = { state: VS; symbol: Sym; label: Lbl; detail: string };
const BADGE: Record<VS, [Sym, Lbl, string]> = {
  verified: ['✓', 'Operational', 'Live API and Mind Light sync verified.'],
  failed: ['!', 'Not operational', 'Latest health check failed.'],
  untested: ['○', 'Unchecked', 'Run a connection check to confirm live access.'],
};
const mk = (s: VS, d?: string | null): OperationalBadgeModel => {
  const [symbol, label, fallback] = BADGE[s];
  return { state: s, symbol, label, detail: d?.trim() || fallback };
};
const BAD = new Set(['error', 'degraded']);

/** Resolve operational verification status for a connector readiness entry. */
export function resolveOperationalBadge(
  e?: (ConnectorReadinessEntry & { reason?: string | null }) | null,
): OperationalBadgeModel | null {
  if (!e) return null;
  const r = e.verificationReason ?? e.errorMessage ?? e.blockedReason ?? e.reason;
  if (e.verificationState === 'failed' || BAD.has(e.status ?? '') || e.reauthRequired)
    return mk('failed', r);
  return isVerifiedConnected(e)
    ? mk(e.verificationState === 'verified' ? 'verified' : 'untested', e.verificationReason)
    : null;
}

/** Resolve operational verification status for a Credential Vault item. */
export const resolveVaultItemBadge = (item: ConnectorVaultItem): OperationalBadgeModel => {
  const s = item.verificationState;
  const bad = s === 'failed' || BAD.has(item.status);
  return mk(bad ? 'failed' : s === 'verified' ? 'verified' : 'untested', item.verificationReason);
};

const USD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const DT: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
};

/** Format an ISO timestamp in deterministic UTC date format without dashes. */
export const formatVaultTimestamp = (iso?: string | null, fallback = 'Never'): string => {
  const d = iso ? new Date(iso) : null;
  return !d || Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString('en-US', DT);
};

/** Format USD totals cleanly without fractional noise. */
export const formatVaultCurrency = (amount?: number | null) =>
  USD.format(typeof amount === 'number' && Number.isFinite(amount) ? amount : 0);

/** Build the read-only access and polling cadence summary for a Vault item. */
export const formatVaultScopeLine = (
  item: Pick<ConnectorVaultItem, 'accessScope' | 'syncIntervalMinutes'>,
) =>
  `${item.accessScope === 'read_only' ? 'Read-only' : 'Scoped'} · every ${Math.max(1, Math.round(item.syncIntervalMinutes || 15))} min`;

/** Format a connector key into a display label when catalog metadata is absent. */
export const formatVaultProviderName = (p: string, names: Map<string, string>): string => {
  const k = p.trim().toLowerCase();
  return names.get(k) || k.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

/** Pre-computed presentation model for one Credential Vault item card. */
export function buildVaultCardView(item: ConnectorVaultItem, names: Map<string, string>) {
  const s = item.whatPhilSees;
  const host = item.allowedHost ? [`Host: ${item.allowedHost}`] : [];
  const meta = [
    ...host,
    formatVaultScopeLine(item),
    `Checked: ${formatVaultTimestamp(item.lastVerifiedAt)}`,
    `Synced: ${formatVaultTimestamp(item.lastSyncedAt)}`,
  ];
  const counts: Array<[string, string | number]> = [
    ['Contacts', s.contactsCount],
    ['Donations', `${s.donationsCount} (${formatVaultCurrency(s.donationsTotalAmount)})`],
    ['Grants', s.grantsCount],
    ['Transactions', s.transactionsCount],
  ];
  const mapped = Object.entries(s.mappedFields || {}).flatMap(([d, fs]) =>
    Array.isArray(fs) ? fs.map((f) => `${d}: ${f}`) : [],
  );
  return {
    name: formatVaultProviderName(item.provider, names),
    badge: resolveVaultItemBadge(item),
    meta,
    counts,
    mapped,
    samples: (s.recentSamples || []).slice(0, 3),
  };
}
