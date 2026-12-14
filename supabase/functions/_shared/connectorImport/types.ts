/**
 * `connector_import` job contract (Edge / Deno runtime).
 *
 * One CRM, grant, work-management, or financial import runs as a chain of
 * worker-lane `phil_jobs` rows. Each job walks a bounded batch of vendor pages
 * within `WORK_WINDOW_MS`, writes each page immediately so memory stays flat
 * across 200,000+ rows, and enqueues a continuation job with the cursor when
 * more records remain. The whole chain shares ONE `integration_sync_runs` row,
 * carried as `syncRunId`.
 *
 * Pure types, error classes, and one parser. No I/O, no `any`, no em dashes.
 */

export const CONNECTOR_IMPORT_KIND = 'connector_import' as const;

export const IMPORT_CONNECTORS = [
  'kindful',
  'salesforce',
  'monday',
  'quickbooks',
  'plaid',
  'stripe',
  'bloomerang',
  'littlegreenlight',
  'lgl',
  'donorperfect',
  'neoncrm',
  'neon',
  'blackbaud',
  'financialedge',
  'financial_edge',
  'fenxt',
  'hubspot',
  'mailchimp',
  'givebutter',
  'givebutter-crm',
  'givebutter_crm',
  'zeffy',
  'submittable',
  'donorbox',
  'ramp',
  'brex',
  'eventbrite',
  'mailerlite',
  'airtable',
  'jotform',
] as const;

export type KnownImportConnector = (typeof IMPORT_CONNECTORS)[number];

export type ImportConnector = KnownImportConnector | (string & {});

export type ImportPhase =
  | 'contacts'
  | 'transactions'
  | 'campaigns'
  | 'opportunities'
  | 'boards'
  | 'accounts'
  | 'customers'
  | 'payment_intents'
  | 'payouts'
  | 'endpoints';

export interface QuarantinedRecord extends Record<string, unknown> {
  external_id: string;
  phase?: string;
  board_id?: string;
  message: string;
}

export interface ImportCounts {
  donors: number;
  gifts: number;
  campaigns?: number;
  grants?: number;
  items?: number;
  accounts?: number;
  transactions?: number;
}

/**
 * Resumable checkpoint across worker slices. Supports numeric `page` (Kindful),
 * vendor cursors (`nextRecordsUrl`, `items_page`, `starting_after`, `sync_cursor`),
 * and universal spec endpoint checkpoints (`endpointKey`, `endpointIndex`, `taken`).
 */
export interface ImportCursor {
  phase: ImportPhase;
  page: number;
  cursor?: string | null;
  boardIndex?: number;
  boardId?: string | null;
  endpointKey?: string;
  endpointIndex?: number;
  taken?: number;
  sliceIndex?: number;
  estimatedSlices?: number | null;
  quarantinedCount?: number;
  reconciledAmount?: number | null;
  sourceTotals?: Record<string, number>;
}

export interface ConnectorImportPayload {
  connector: ImportConnector;
  /** The person who asked; the notice goes to them. */
  requestedBy: string;
  threadId?: string;
  /** Carried untouched so a generic promise closer can read it. */
  promiseId?: string;
  /** Set on continuation jobs (or pre-opened run starts). */
  syncRunId?: string;
  rootJobId?: string;
  cursor?: ImportCursor;
  /** Running totals written by earlier jobs in the chain. */
  counts?: ImportCounts;
  /** Total vendor pages walked across the whole chain so far. */
  pages?: number;
  /** Position of this job in the chain, 0 for the first. */
  step?: number;
  sourceTotals?: Record<string, number>;
  estimatedSlices?: number | null;
  quarantinedCount?: number;
  reconciledAmount?: number | null;
  forceOverwrite?: boolean;
  isScheduledSweep?: boolean;
}

/** What a job leaves in `phil_jobs.result`. */
export interface ConnectorImportResult extends Record<string, unknown> {
  connector: ImportConnector;
  syncRunId: string | null;
  counts: ImportCounts;
  /** True when this job handed the rest of the walk to a continuation job. */
  continued: boolean;
  cursor: ImportCursor | null;
  sourceTotals?: Record<string, number>;
  sliceIndex?: number;
  estimatedSlices?: number | null;
  quarantinedCount?: number;
  reconciledAmount?: number | null;
  rateLimitedRetryAfterMs?: number;
}

export class RateLimitRetryError extends Error {
  readonly provider: ImportConnector;
  readonly retryAfterMs: number;

  constructor(provider: ImportConnector, retryAfterMs: number, detail?: string) {
    const normalizedMs = Math.max(1_000, Math.ceil(retryAfterMs));
    super(
      detail ??
        `${provider} rate limited the import [429]; retrying after ${Math.ceil(normalizedMs / 1000)}s`,
    );
    this.name = 'RateLimitRetryError';
    this.provider = provider;
    this.retryAfterMs = normalizedMs;
  }
}

/** Non-retryable vendor authentication refusal (401/403 or revoked token). */
export class ConnectorAuthError extends Error {
  readonly provider: string;
  readonly status: number;

  constructor(provider: string, status: number, detail?: string) {
    super(detail ?? `${provider} refused the saved credentials (${status})`);
    this.name = 'ConnectorAuthError';
    this.provider = provider;
    this.status = status;
  }
}

const KNOWN_CONNECTOR_SET: ReadonlySet<string> = new Set(IMPORT_CONNECTORS);
const DYNAMIC_SLUG_RE = /^[a-z][a-z0-9_-]{1,62}$/;

const PINNED_PHASES: Readonly<Record<string, ReadonlySet<ImportPhase>>> = {
  kindful: new Set<ImportPhase>(['contacts', 'transactions']),
  salesforce: new Set<ImportPhase>(['campaigns', 'contacts', 'opportunities']),
  monday: new Set<ImportPhase>(['boards', 'contacts', 'transactions']),
  quickbooks: new Set<ImportPhase>(['accounts', 'transactions']),
  plaid: new Set<ImportPhase>(['transactions']),
  stripe: new Set<ImportPhase>([
    'customers',
    'payment_intents',
    'payouts',
    'contacts',
    'transactions',
  ]),
};

const SPEC_PHASES: ReadonlySet<ImportPhase> = new Set<ImportPhase>([
  'endpoints',
  'contacts',
  'transactions',
  'accounts',
]);

export function isKnownImportConnector(value: unknown): value is KnownImportConnector {
  return typeof value === 'string' && KNOWN_CONNECTOR_SET.has(value);
}

export function isImportConnector(value: unknown): value is ImportConnector {
  return (
    typeof value === 'string' && (KNOWN_CONNECTOR_SET.has(value) || DYNAMIC_SLUG_RE.test(value))
  );
}

export function initialPhaseForConnector(connector: ImportConnector): ImportPhase {
  if (connector === 'kindful') return 'contacts';
  if (connector === 'salesforce') return 'campaigns';
  if (connector === 'monday') return 'boards';
  if (connector === 'quickbooks') return 'accounts';
  if (connector === 'plaid') return 'transactions';
  if (connector === 'stripe') return 'customers';
  return 'endpoints';
}

function validPhasesForConnector(connector: ImportConnector): ReadonlySet<ImportPhase> {
  return PINNED_PHASES[connector] ?? SPEC_PHASES;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function whole(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number.NaN;
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseNumericBag(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseCursor(connector: ImportConnector, value: unknown): ImportCursor | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const page = whole(raw.page);
  const phase = raw.phase as ImportPhase;
  if (page === null || !validPhasesForConnector(connector).has(phase)) return null;
  const out: ImportCursor = { phase, page };
  if (raw.cursor === null || typeof raw.cursor === 'string') out.cursor = raw.cursor;
  const boardIndex = whole(raw.boardIndex);
  if (boardIndex !== null) out.boardIndex = boardIndex;
  if (raw.boardId === null || typeof raw.boardId === 'string') out.boardId = raw.boardId;
  const endpointKey = text(raw.endpointKey);
  if (endpointKey) out.endpointKey = endpointKey;
  const endpointIndex = whole(raw.endpointIndex);
  if (endpointIndex !== null) out.endpointIndex = endpointIndex;
  const taken = whole(raw.taken);
  if (taken !== null) out.taken = taken;
  const sliceIndex = whole(raw.sliceIndex);
  if (sliceIndex !== null) out.sliceIndex = sliceIndex;
  const estimatedSlices = whole(raw.estimatedSlices);
  if (raw.estimatedSlices === null || estimatedSlices !== null) {
    out.estimatedSlices = estimatedSlices;
  }
  const quarantinedCount = whole(raw.quarantinedCount);
  if (quarantinedCount !== null) out.quarantinedCount = quarantinedCount;
  const reconciledAmount = finiteNumber(raw.reconciledAmount);
  if (raw.reconciledAmount === null || reconciledAmount !== null) {
    out.reconciledAmount = reconciledAmount;
  }
  const sourceTotals = parseNumericBag(raw.sourceTotals);
  if (sourceTotals) out.sourceTotals = sourceTotals;
  return out;
}

function parseCounts(value: unknown): ImportCounts {
  const raw = value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: ImportCounts = {
    donors: whole(raw.donors) ?? 0,
    gifts: whole(raw.gifts) ?? 0,
  };
  const campaigns = whole(raw.campaigns);
  if (campaigns !== null) out.campaigns = campaigns;
  const grants = whole(raw.grants);
  if (grants !== null) out.grants = grants;
  const items = whole(raw.items);
  if (items !== null) out.items = items;
  const accounts = whole(raw.accounts);
  if (accounts !== null) out.accounts = accounts;
  const transactions = whole(raw.transactions);
  if (transactions !== null) out.transactions = transactions;
  return out;
}

/** The payload, or null when it is not a well-formed import request. */
export function parseImportPayload(
  payload: Record<string, unknown>,
): ConnectorImportPayload | null {
  const requestedBy = text(payload.requestedBy);
  if (!isImportConnector(payload.connector) || !requestedBy) return null;
  const connector = payload.connector;
  const cursor = parseCursor(connector, payload.cursor);
  if (cursor === null) return null;
  const syncRunId = text(payload.syncRunId);
  if ((cursor === undefined) !== (syncRunId === undefined)) return null;
  const sourceTotals = parseNumericBag(payload.sourceTotals);
  const estimatedSlices = whole(payload.estimatedSlices);
  const quarantinedCount = whole(payload.quarantinedCount);
  const reconciledAmount = finiteNumber(payload.reconciledAmount);
  return {
    connector,
    requestedBy,
    threadId: text(payload.threadId),
    promiseId: text(payload.promiseId),
    syncRunId,
    rootJobId: text(payload.rootJobId),
    cursor,
    counts: parseCounts(payload.counts),
    pages: whole(payload.pages) ?? 0,
    step: whole(payload.step) ?? 0,
    ...(sourceTotals ? { sourceTotals } : {}),
    ...(estimatedSlices !== null ? { estimatedSlices } : {}),
    ...(quarantinedCount !== null ? { quarantinedCount } : {}),
    ...(reconciledAmount !== null ? { reconciledAmount } : {}),
    ...(payload.forceOverwrite === true ? { forceOverwrite: true } : {}),
    ...(payload.isScheduledSweep === true ? { isScheduledSweep: true } : {}),
  };
}

export interface ImportPage {
  records: unknown[];
  next: number | null;
}

export interface ImportPageSource {
  fetchPage(
    phase: ImportPhase,
    page: number,
    apiKey: string,
    signal: AbortSignal,
  ): Promise<ImportPage>;
}

export interface ChunkedSlicePageInput {
  nonprofitId: string;
  connectorId: string;
  runId: string;
  cursor: ImportCursor;
  nowIso: string;
  signal: AbortSignal;
  forceOverwrite?: boolean;
  isScheduledSweep?: boolean;
}

export interface ChunkedSlicePageOutcome {
  nextCursor: ImportCursor | null;
  countsDelta: Partial<ImportCounts>;
  amountDelta?: number;
  quarantined: QuarantinedRecord[];
  sourceTotals?: Record<string, number>;
  estimatedSlices?: number;
}

export interface ChunkedConnectorSliceSource {
  readonly provider: ImportConnector;
  fetchManifest?(input: {
    nonprofitId: string;
    connectorId: string;
    signal: AbortSignal;
  }): Promise<{ sourceTotals: Record<string, number>; estimatedSlices: number }>;
  processPage(input: ChunkedSlicePageInput): Promise<ChunkedSlicePageOutcome>;
}

export interface KnownContact {
  id: string;
  externalId: string;
  name: string | null;
  email: string | null;
}

export interface ImportConnectorRow {
  id: string;
  status: string;
  is_enabled: boolean;
  settings?: Record<string, unknown>;
  account_metadata?: Record<string, unknown>;
  cursor?: Record<string, unknown>;
}

export interface ImportNotice {
  nonprofitId: string;
  userId: string;
  syncRunId: string | null;
  dedupeKey: string;
  title: string;
  body: string;
}

export interface ConnectorImportStore {
  loadConnector(nonprofitId: string, provider: ImportConnector): Promise<ImportConnectorRow | null>;
  loadApiKey(nonprofitId: string, provider: ImportConnector): Promise<string | null>;
  openSyncRun(input: {
    nonprofitId: string;
    connectorId: string;
    rootJobId: string;
    provider?: ImportConnector;
    sourceTotals?: Record<string, number>;
  }): Promise<string>;
  recordProgress(input: {
    runId: string;
    rootJobId: string;
    provider?: ImportConnector;
    counts: ImportCounts;
    cursor: ImportCursor;
    sourceTotals?: Record<string, number>;
    quarantined?: QuarantinedRecord[];
  }): Promise<void>;
  closeSyncRun(input: {
    runId: string;
    nonprofitId: string;
    connectorId: string;
    provider?: ImportConnector;
    counts: ImportCounts;
    error: string | null;
    cursor?: Record<string, unknown>;
    sourceTotals?: Record<string, number>;
    quarantined?: QuarantinedRecord[];
    reconciledAmount?: number | null;
  }): Promise<void>;
  findContacts(
    nonprofitId: string,
    connectorId: string,
    externalIds: string[],
  ): Promise<KnownContact[]>;
  writeContacts(
    nonprofitId: string,
    rows: Record<string, unknown>[],
    known: KnownContact[],
  ): Promise<void>;
  writeGifts(rows: Record<string, unknown>[]): Promise<void>;
  enqueueContinuation(input: {
    nonprofitId: string;
    userId: string;
    payload: ConnectorImportPayload;
    idempotencyKey: string;
    runAfter?: string;
  }): Promise<'queued' | 'duplicate' | 'failed'>;
  insertNotice(notice: ImportNotice): Promise<void>;
}
