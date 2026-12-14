/**
 * Canonical integrations catalog - the single source of truth for which tools a
 * nonprofit can bring into Mind Light, organized by type, with honest status and
 * a prescriptive "how to add" for each.
 *
 * -- The two ways in, and why the catalog names them ---------------------------
 *
 * `connect` is the field that decides what the UI offers, and it is stated per
 * row rather than derived from `status`, because those two answer different
 * questions and conflating them is what produced buttons that could not succeed.
 *
 *   sync   : `useConnectLauncher` has a real branch for this key. Clicking
 *            Connect starts a Plaid/Stripe/OAuth/API-key flow that either works
 *            or reports a real provider error. NEVER set this for a key the
 *            launcher does not handle: its fallthrough is an honest "cannot
 *            connect" alert, so an unhandled key ships a button that always
 *            fails.
 *   import : no adapter, and one is not claimed. The org exports from the tool
 *            it already runs and drops the file here, which is a real path
 *            today (workspace upload -> `file-ingest` text extraction ->
 *            Phil's corpus, plus the domain importers where one exists).
 *
 * The catalog is deliberately much wider than the sync set. A food bank running
 * Primarius and Link2Feed is not served by a page that lists fourteen donor CRMs
 * and calls that "integrations"; it is served by seeing its own stack named and
 * being told, truthfully, how its data gets in. `import` is not a placeholder for
 * a connector we have not built. It is the answer for the long tail, and for most
 * of this list it is the answer permanently, because these tools are the org's
 * system of record and should stay that way.
 *
 * -- Status is about confidence, not about the path ----------------------------
 *
 *   live   : working today. For `sync` rows that means a real adapter plus
 *            credentials; for `import` rows it means the export path is known to
 *            land somewhere useful.
 *   beta   : adapter is built and unit-tested but the OAuth app is not
 *            registered, so the consent hop cannot complete yet. The button
 *            still exists and still reports the provider's own failure rather
 *            than a false success. Do not promote one of these to `live`
 *            without verifying the authorize hop end to end.
 *   planned: named so the org can tell us it uses this, and so Phil can read it
 *            in the tool inventory. Carries `connect: 'import'`, so there is no
 *            button here that does nothing.
 *
 * Direction is inbound for everything today. Outbound / Phil-invoked writes are a
 * separate, drafted effort (`phil-connectors-action`).
 */

export type ConnectorType =
  | 'payments'
  | 'accounting'
  | 'crm'
  | 'events'
  | 'grants'
  | 'marketing'
  | 'programs'
  | 'food'
  | 'volunteers'
  | 'comms'
  | 'meetings'
  | 'files'
  | 'forms'
  | 'productivity'
  | 'people'
  | 'web';

export type ConnectorStatus = 'live' | 'beta' | 'planned';

/** How a connection is authorized. Maps to the real add-path. */
export type ConnectorAuth = 'oauth' | 'api_key' | 'plaid_link' | 'stripe_connect' | 'deep_link';

/**
 * Which of the two ways in this row offers. See the header: `sync` is a promise
 * that `useConnectLauncher` can keep, `import` is the export-and-drop path.
 */
export type ConnectorConnect = 'sync' | 'import';

export type SyncDirection = 'inbound' | 'outbound' | 'two_way';

export type ConnectorDestinationDomain = 'Finance' | 'Grants' | 'Donors' | 'Workspace';

export interface ConnectorPreviewMetric {
  value: string;
  label: string;
}

export interface ConnectorModalPreview {
  subtitle: string;
  destination: ConnectorDestinationDomain;
  badgeAbbr: string;
  metrics: readonly ConnectorPreviewMetric[];
  recentItems: readonly string[];
  recommended: boolean;
}

export interface ConnectorSpec {
  key: string;
  name: string;
  type: ConnectorType;
  status: ConnectorStatus;
  connect: ConnectorConnect;
  auth: ConnectorAuth;
  direction: SyncDirection;
  /** What data flows once connected. */
  syncs: string;
  /** One-line prescriptive how-to-add (full steps live in docs/integrations). */
  add: string;
  color: string;
  abbr: string;
  /**
   * Extra words a person might type looking for this tool: the vendor that owns
   * it, the old product name, the job it does. Searched alongside the name so
   * "Bonterra", "Social Solutions" and "case management" all reach Apricot.
   */
  aka?: string;
  /** Optional subtitle displayed in the unified Connect your tools modal. */
  modalSubtitle?: string;
  /** Workspace destination pill ('Finance' | 'Grants' | 'Donors' | 'Workspace'). */
  destination?: ConnectorDestinationDomain;
  /**
   * Optional preview copy. The modal resolver does not show it: a disconnected
   * organization has no totals, and the catalog must not invent them.
   */
  previewMetrics?: readonly ConnectorPreviewMetric[];
  /** Recent synced activity lines. Ignored by the modal resolver for the same reason. */
  recentItems?: readonly string[];
  /**
   * Static hint only. The Connect drawer ranks from the nonprofit record
   * (`rankConnectors`) and does not read this flag.
   */
  recommended?: boolean;
}

export interface ConnectorTypeGroup {
  type: ConnectorType;
  label: string;
  blurb: string;
}

export const CONNECTOR_TYPES: readonly ConnectorTypeGroup[] = [
  {
    type: 'payments',
    label: 'Donations and payments',
    blurb: 'Take gifts and see the money land.',
  },
  { type: 'accounting', label: 'Accounting and finance', blurb: 'Your books and bank, in sync.' },
  {
    type: 'crm',
    label: 'Donor CRM and fundraising',
    blurb: 'Bring your donors and gift history in.',
  },
  {
    type: 'events',
    label: 'Events, auctions and peer-to-peer',
    blurb: 'Ticketing, bidding, and campaign pages.',
  },
  { type: 'grants', label: 'Grants and funders', blurb: 'Pipeline, applications, and reporting.' },
  { type: 'marketing', label: 'Email and marketing', blurb: 'Reach supporters and measure it.' },
  {
    type: 'programs',
    label: 'Case and program management',
    blurb: 'The people you serve, and what you delivered.',
  },
  {
    type: 'food',
    label: 'Food, inventory and distribution',
    blurb: 'Pounds in, pounds out, and who received them.',
  },
  {
    type: 'volunteers',
    label: 'Volunteers and scheduling',
    blurb: 'Shifts, hours, and who showed up.',
  },
  {
    type: 'comms',
    label: 'Communication',
    blurb: 'Alerts and messages where your team already works.',
  },
  {
    type: 'meetings',
    label: 'Meetings and notes',
    blurb: 'What was said, and what it committed you to.',
  },
  {
    type: 'files',
    label: 'Files and documents',
    blurb: 'The drive your organization already lives in.',
  },
  { type: 'forms', label: 'Forms and surveys', blurb: 'Intake, applications, and feedback.' },
  {
    type: 'productivity',
    label: 'Work management',
    blurb: 'Tasks, projects, and the spreadsheet that runs everything.',
  },
  { type: 'people', label: 'HR, payroll and people', blurb: 'Staff, time, and what it costs.' },
  { type: 'web', label: 'Website and storefront', blurb: 'Where supporters find you.' },
] as const;

export { CONNECTORS } from './connectorRows';
import { CONNECTORS } from './connectorRows';

/** Connectors grouped by type, in display order, groups with no members dropped. */
export function connectorsByType(
  rows: readonly ConnectorSpec[] = CONNECTORS,
): Array<{ group: ConnectorTypeGroup; connectors: ConnectorSpec[] }> {
  return CONNECTOR_TYPES.map((group) => ({
    group,
    connectors: rows.filter((c) => c.type === group.type),
  })).filter((entry) => entry.connectors.length > 0);
}

/**
 * The rows a Connect button can actually be offered for.
 *
 * Callers that render a connect affordance MUST read this rather than filtering
 * on `status`, because `beta` rows are connectable (they fail with the
 * provider's own error) while `planned` rows are not connectable at all.
 */
export function syncConnectors(): ConnectorSpec[] {
  return CONNECTORS.filter((c) => c.connect === 'sync');
}

export function resolveConnectorDestination(spec: ConnectorSpec): ConnectorDestinationDomain {
  if (spec.destination) return spec.destination;
  if (spec.type === 'accounting' || spec.type === 'payments' || spec.type === 'people') {
    return 'Finance';
  }
  if (spec.type === 'grants') return 'Grants';
  if (spec.type === 'crm' || spec.type === 'events' || spec.type === 'marketing') {
    return 'Donors';
  }
  return 'Workspace';
}

const MODAL_BADGE_ABBR_OVERRIDES: Record<string, string> = {
  quickbooks: 'QB',
  submittable: 'S',
  zeffy: 'Z',
  bloomerang: 'B',
};

/**
 * Catalog copy for the connect modal. Metrics and recent lines stay empty:
 * a disconnected organization has no totals to preview, and the catalog must
 * not invent donors, gifts, or ledger balances.
 */
export function resolveConnectorModalMeta(spec: ConnectorSpec): ConnectorModalPreview {
  return {
    subtitle: spec.modalSubtitle ?? spec.syncs,
    destination: resolveConnectorDestination(spec),
    badgeAbbr: MODAL_BADGE_ABBR_OVERRIDES[spec.key] ?? spec.abbr,
    metrics: [],
    recentItems: [],
    recommended: spec.recommended === true,
  };
}

/**
 * Free-text match over name, what it syncs, modal subtitle, destination, and `aka` synonyms.
 */
export function matchesConnectorQuery(spec: ConnectorSpec, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const destination = resolveConnectorDestination(spec).toLowerCase();
  return (
    spec.name.toLowerCase().includes(q) ||
    spec.syncs.toLowerCase().includes(q) ||
    spec.type.toLowerCase().includes(q) ||
    destination.includes(q) ||
    (spec.modalSubtitle ? spec.modalSubtitle.toLowerCase().includes(q) : false) ||
    (spec.aka ? spec.aka.toLowerCase().includes(q) : false)
  );
}
