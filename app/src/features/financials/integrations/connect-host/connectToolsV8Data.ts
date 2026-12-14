import {
  resolveClientOperationalMode,
  type ConnectorReadinessEntry,
} from '@api/domains/integrations';
import {
  CONNECTORS,
  matchesConnectorQuery,
  resolveConnectorModalMeta,
  type ConnectorDestinationDomain,
  type ConnectorPreviewMetric,
  type ConnectorSpec,
} from '@config/integrations/catalog';
import type { StagedVaultLoginAction } from '@features/phil';
import { sumNonAmountTotals } from './connectConfirmationFormat';
import { rankConnectors, type NonprofitConnectSignals } from './rankConnectors';
import { LAUNCHER_PROVIDER_KEYS, type PhilConnectConfirmation } from './useConnectLauncher';

export const CONNECTED_TOOLS_STORAGE_KEY = 'ml_connected_tools_v1';
export const CONNECTED_TOOLS_UPDATED_EVENT = 'ml-connected-tools-updated';
export const OPEN_CONNECT_TOOLS_MODAL_EVENT = 'ml-open-connect-tools-modal';
export const BACKGROUND_SYNC_COPY =
  'Automatic background sync active (every 15 min). Phil reads from your synced Mind Light record without calling external tools.';
export const CONNECT_TOOL_COUNT = CONNECTORS.length;
export type ConnectToolsFilterTab = 'recommended' | 'all' | 'Finance' | 'Grants' | 'Donors';
export type ConnectToolsPrincipalKind =
  'nonprofit' | 'foundation' | 'corporate' | 'board' | 'donor' | 'beneficiary';
export type ToolConnectionPhase = 'idle' | 'syncing' | 'connected' | 'reauth_required';
export type ToolActionRoute = 'direct_connect' | 'phil_intake';
export interface ConnectedToolsUpdatedDetail {
  connectedTools: string[];
}
export interface OpenConnectToolsModalDetail {
  initialQuery?: string;
  initialFilter?: ConnectToolsFilterTab;
  principalKind?: ConnectToolsPrincipalKind | null;
  stackItems?: NonNullable<StagedVaultLoginAction['stackItems']>;
}
export interface ResolvedConnectToolView {
  displayName: string;
  subtitle: string;
  badgeAbbr: string;
  brandColor: string;
  destination: ConnectorDestinationDomain;
  readOnlyNote: string;
  signInLabel: string;
  metrics: readonly ConnectorPreviewMetric[];
  recentItems: readonly string[];
  recommended: boolean;
}

export const BROWSE_TOOLS_LABEL = `Browse ${CONNECT_TOOL_COUNT} tools`;
export const BROWSE_SEARCH_PLACEHOLDER = `Browse ${CONNECT_TOOL_COUNT} integrations by name, category, or workflow...`;
export const FILTER_TABS: ReadonlyArray<{ id: ConnectToolsFilterTab; label: string }> = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'all', label: BROWSE_TOOLS_LABEL },
  { id: 'Finance', label: 'Finance' },
  { id: 'Grants', label: 'Grants' },
  { id: 'Donors', label: 'Donors' },
];

const V8_CORE_TOOL_OVERRIDES: Record<string, ResolvedConnectToolView> = Object.fromEntries(
  [
    'plaid|Your bank|Bank accounts, through Plaid|P|#111111|Finance|Read-only. Phil never moves money or changes anything at your bank.|Signing in with Plaid',
    'quickbooks|QuickBooks|Accounting|qb|#2ca01c|Finance||Signing in with Intuit',
    'submittable|Submittable|Grant applications|S|#3b5bdb|Grants||',
    'zeffy|Zeffy|Donations|Z|#7c3aed|Donors||',
    'bloomerang|Bloomerang|Donor CRM|B|#3b6ea8|Donors||',
  ].map((s): [string, ResolvedConnectToolView] => {
    const p = s.split('|');
    return [
      p[0],
      {
        displayName: p[1],
        subtitle: p[2],
        badgeAbbr: p[3],
        brandColor: p[4],
        destination: p[5] as ConnectorDestinationDomain,
        readOnlyNote: p[6] || `Read-only. Phil never changes anything in ${p[1]}.`,
        signInLabel: p[7] || `Signing in to ${p[1]}`,
        metrics: [],
        recentItems: [],
        recommended: true,
      },
    ];
  }),
);

const KNOWN_PORTAL_DOMAINS: Readonly<Record<string, string>> = Object.fromEntries(
  'adp:workforcenow.adp.com|apricot:apricot.socialsolutions.com|candid:candid.org|paypal:paypal.com|gusto:app.gusto.com|instrumentl:instrumentl.com|xero:go.xero.com|billcom:app.bill.com|expensify:expensify.com|keela:app.keela.co|square:squareup.com|mealconnect:mealconnect.org|link2feed:app.link2feed.com|oasisinsight:oasisinsight.net|pantrysoft:app.pantrysoft.com'
    .split('|')
    .map((p) => p.split(':')),
);
const DIRECT_LIVE_MODES = new Set<string>(
  'oauth_live,link_live,api_key_live,rest_api_key'.split(','),
);
export const SPEC_BY_KEY = new Map<string, ConnectorSpec>(CONNECTORS.map((c) => [c.key, c]));

export const isVerifiedConnected = (e?: ConnectorReadinessEntry | null): boolean =>
  Boolean(
    e?.connected &&
    !e.reauthRequired &&
    !/^(error|syncing)$/.test(e.status) &&
    e.syncRunStatus !== 'running',
  );

export function resolveToolPhase(
  syncing: boolean,
  entry?: ConnectorReadinessEntry | null,
): ToolConnectionPhase {
  if (syncing || entry?.status === 'syncing' || entry?.syncRunStatus === 'running')
    return 'syncing';
  if (entry?.reauthRequired || entry?.status === 'error') return 'reauth_required';
  return isVerifiedConnected(entry) ? 'connected' : 'idle';
}

export function computePortingProgress(r?: ConnectorReadinessEntry | null) {
  const totalSynced = sumNonAmountTotals(r?.syncedCounts);
  const totalSource = sumNonAmountTotals(r?.sourceTotals);
  const pct =
    totalSource > 0 ? Math.min(100, Math.max(0, Math.round((totalSynced / totalSource) * 100))) : 0;
  return {
    totalSynced,
    totalSource,
    pct,
    sliceIndex: r?.sliceIndex ?? null,
    estimatedSlices: r?.estimatedSlices ?? null,
    quarantinedCount: r?.quarantinedCount ?? 0,
  };
}

export function resolveConnectToolView(spec: ConnectorSpec): ResolvedConnectToolView {
  const override = V8_CORE_TOOL_OVERRIDES[spec.key];
  if (override) return override;
  const b = resolveConnectorModalMeta(spec);
  const readOnlyNote = `Read-only. Phil never changes anything in ${spec.name}.`;
  return {
    displayName: spec.name,
    subtitle: b.subtitle,
    badgeAbbr: b.badgeAbbr,
    brandColor: spec.color,
    destination: b.destination,
    readOnlyNote,
    signInLabel: `Signing in to ${spec.name}`,
    metrics: [],
    recentItems: [],
    recommended: b.recommended,
  };
}

export function resolveToolActionRoute(
  spec: ConnectorSpec,
  readiness?: ConnectorReadinessEntry | null,
): ToolActionRoute {
  const mode = readiness?.operationalMode ?? resolveClientOperationalMode(spec.key);
  return mode !== 'blocked' &&
    DIRECT_LIVE_MODES.has(mode) &&
    LAUNCHER_PROVIDER_KEYS.includes(spec.key)
    ? 'direct_connect'
    : 'phil_intake';
}

export function resolvePortalDomain(spec: ConnectorSpec): string | null {
  const explicit = (spec as ConnectorSpec & { domain?: string }).domain?.trim().toLowerCase();
  if (explicit && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(explicit)) return explicit;
  return KNOWN_PORTAL_DOMAINS[spec.key] ?? null;
}

export function buildRealSyncedMetrics(
  syncedCounts?: Record<string, number> | null,
): ConnectorPreviewMetric[] {
  if (!syncedCounts) return [];
  return Object.entries(syncedCounts)
    .filter(([, n]) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    .slice(0, 3)
    .map(([k, n]) => ({
      value: Math.floor(n).toLocaleString('en-US'),
      label:
        k === 'grant_applications'
          ? 'Submissions'
          : k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    }));
}

const SYNC_DT: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
};

export function formatSyncedStatusLine(readiness?: ConnectorReadinessEntry | null): string {
  const parsed = readiness?.lastSyncedAt ? new Date(readiness.lastSyncedAt) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) {
    return `Connected · Synced ${parsed.toLocaleDateString('en-US', SYNC_DT)}`;
  }
  return readiness?.status === 'syncing'
    ? 'Connected · Sync in progress'
    : 'Connected · Initial sync queued';
}

export function readConnectedTools(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw: unknown = JSON.parse(
      window.localStorage.getItem(CONNECTED_TOOLS_STORAGE_KEY) ?? '[]',
    );
    if (!Array.isArray(raw)) return [];
    const norm = raw
      .filter((v): v is string => typeof v === 'string')
      .map((v) => v.trim().toLowerCase());
    return Array.from(new Set(norm.filter(Boolean)));
  } catch {
    return [];
  }
}

export function addConnectedTools(keys: readonly string[]): string[] {
  const next = Array.from(
    new Set([...readConnectedTools(), ...keys.map((k) => k.trim().toLowerCase()).filter(Boolean)]),
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(CONNECTED_TOOLS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota errors */
    }
    window.dispatchEvent(
      new CustomEvent<ConnectedToolsUpdatedDetail>(CONNECTED_TOOLS_UPDATED_EVENT, {
        detail: { connectedTools: next },
      }),
    );
  }
  return next;
}

export const getDefaultSyncDelayMs = (explicitDelay?: number): number =>
  typeof explicitDelay === 'number' ? explicitDelay : 0;

const PRINCIPAL_RECOMMENDED_STACKS: Readonly<
  Partial<Record<ConnectToolsPrincipalKind, ReadonlyArray<{ key: string; reason: string }>>>
> = {
  foundation: [
    { key: 'foundant', reason: 'Foundation grant lifecycle, applications, and follow-up reports.' },
    { key: 'fluxx', reason: 'Grantmaker portal for awards, payments, and grantee reporting.' },
    { key: 'submittable', reason: 'Inbound grant applications and review workflows.' },
    { key: 'candid', reason: 'Grantee 990 verification and funder directory records.' },
    { key: 'plaid', reason: 'Foundation bank accounts and grant disbursement reconciliation.' },
    { key: 'quickbooks', reason: 'Grantmaking books, payouts, and fund accounting.' },
    { key: 'sageintacct', reason: 'Multi-fund accounting and grant tracking dimensions.' },
    { key: 'netsuite', reason: 'Enterprise ledger and multi-year grant budgets.' },
  ],
  corporate: [
    { key: 'adp', reason: 'Employee roster and payroll giving exports via CSV or email drop.' },
    { key: 'gusto', reason: 'Payroll journal and employee roster exports.' },
    { key: 'rippling', reason: 'Employee directory and payroll giving roster.' },
    { key: 'paylocity', reason: 'Workforce roster and payroll allocation reports.' },
    { key: 'plaid', reason: 'Corporate giving account balances and ACH disbursements.' },
    { key: 'stripe', reason: 'Corporate giving checkout and payout reconciliation.' },
    { key: 'quickbooks', reason: 'CSR budget tracking and matching gift accounting.' },
    { key: 'netsuite', reason: 'Enterprise ERP and CSR disbursement ledger.' },
  ],
};

export function principalHeaderSubtitle(principalKind?: ConnectToolsPrincipalKind | null): string {
  if (principalKind === 'foundation') {
    return 'Connect grantmaking, banking, and accounting tools for your foundation.';
  }
  if (principalKind === 'corporate') {
    return 'Connect HR, payroll, banking, and CSR disbursement tools for your giving program.';
  }
  return 'Phil reads them, fills in your workspace and keeps it in sync.';
}

export function principalRecommendationReasons(
  principalKind?: ConnectToolsPrincipalKind | null,
): Map<string, string> | null {
  if (!principalKind) return null;
  const stack = PRINCIPAL_RECOMMENDED_STACKS[principalKind];
  if (!stack) return null;
  return new Map(stack.map((item) => [item.key, item.reason]));
}

export function filterAndOrderConnectors(
  query: string,
  activeFilter: ConnectToolsFilterTab,
  connectedSet: ReadonlySet<string>,
  signals: NonprofitConnectSignals = {},
  principalKind?: ConnectToolsPrincipalKind | null,
): ConnectorSpec[] {
  const ordered = [...CONNECTORS].sort((a, b) => a.name.localeCompare(b.name));
  const trimmed = query.trim();
  const lowered = trimmed.toLowerCase();
  const isDomain =
    activeFilter === 'Finance' || activeFilter === 'Grants' || activeFilter === 'Donors';
  if (trimmed.length > 0) {
    return ordered.filter((spec) => {
      const view = resolveConnectToolView(spec);
      const hit =
        matchesConnectorQuery(spec, trimmed) ||
        view.displayName.toLowerCase().includes(lowered) ||
        view.subtitle.toLowerCase().includes(lowered);
      return hit && (!isDomain || view.destination === activeFilter);
    });
  }
  if (activeFilter === 'recommended') {
    const connected = ordered.filter((spec) => connectedSet.has(spec.key));
    const seen = new Set(connected.map((spec) => spec.key));
    const principalStack = principalKind ? PRINCIPAL_RECOMMENDED_STACKS[principalKind] : undefined;
    if (principalStack) {
      const curated = principalStack
        .map((row) => SPEC_BY_KEY.get(row.key))
        .filter((spec): spec is ConnectorSpec => Boolean(spec) && !seen.has(spec.key));
      return [...connected, ...curated];
    }
    const ranked = rankConnectors(signals, CONNECTORS, connectedSet);
    const fresh = ranked
      .map((row) => SPEC_BY_KEY.get(row.key))
      .filter((spec): spec is ConnectorSpec => Boolean(spec) && !seen.has(spec.key));
    return [...connected, ...fresh];
  }
  return isDomain
    ? ordered.filter((spec) => resolveConnectToolView(spec).destination === activeFilter)
    : ordered;
}

export function recommendationReasons(
  signals: NonprofitConnectSignals,
  connectedSet: ReadonlySet<string>,
): Map<string, string> {
  return new Map(
    rankConnectors(signals, CONNECTORS, connectedSet).map((row) => [row.key, row.reason]),
  );
}

export function resolveFooterSummary(connectedSet: ReadonlySet<string>) {
  const connectedCount = connectedSet.size;
  const hasAnyConnected = connectedCount > 0;
  const footerText = hasAnyConnected
    ? `${connectedCount} connected · Auto-synced every 15 min`
    : '0 connected · Read-only, auto-synced every 15 min';
  return { connectedCount, hasAnyConnected, footerText };
}

export const buildConfirmedReadiness = (
  prev: ConnectorReadinessEntry | undefined,
  key: string,
  d: PhilConnectConfirmation,
): ConnectorReadinessEntry => ({
  provider: key,
  operationalMode: prev?.operationalMode ?? resolveClientOperationalMode(key),
  connected: true,
  status: d.status === 'queued' ? 'syncing' : 'connected',
  lastSyncedAt: prev?.lastSyncedAt ?? new Date().toISOString(),
  reauthRequired: false,
  errorCount: 0,
  warningCount: 0,
  errorMessage: null,
  syncedCounts: d.syncedCounts ?? prev?.syncedCounts ?? {},
  sourceTotals: d.sourceTotals ?? prev?.sourceTotals ?? {},
  syncRunId: d.syncRunId ?? prev?.syncRunId ?? null,
  syncRunStatus: d.status === 'queued' ? 'running' : 'completed',
  sliceIndex: d.sliceIndex ?? prev?.sliceIndex ?? null,
  estimatedSlices: d.estimatedSlices ?? prev?.estimatedSlices ?? null,
  quarantinedCount: d.quarantinedCount ?? prev?.quarantinedCount ?? 0,
  blockedReason: null,
});
