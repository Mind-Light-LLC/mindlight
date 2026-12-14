/**
 * The read port behind `get_activity_digest` (thread 4, "what happened this
 * week"): the row shapes one digest reads, the query it is asked, and the caps.
 *
 * Domain facts live here as plain data (which workspaces a digest covers, which
 * recurring-gift states count as lapsed). The numeric caps in
 * `ACTIVITY_DIGEST_LIMITS` are a MODEL fact: they size tokens and read latency
 * against today's tier. They are a `ration` shim (`activity-digest-limits`),
 * recorded in scripts/audit/shim_registry.json by the wiring cell (T24), not
 * here. Re-tune the numbers; do not delete them.
 *
 * The Edge implementation is `phil/lib/activityDigestPort.ts`. No `any`. No em dashes.
 */

/** A `ration` (shim `activity-digest-limits`, registered by T24): re-tune, never delete. */
export const ACTIVITY_DIGEST_LIMITS = {
  /** The most rows one window shows (one per workspace, so this rarely binds). */
  maxRowsPerPeriod: 8,
  /** Rows read per source per call, before any filtering. */
  readLimit: 200,
  /** The longest headline or detail line, in characters. */
  textChars: 240,
  /** The longest text the model sees back from one call. */
  modelTextChars: 1800,
} as const;

export type ActivityDigestLimits = {
  readonly [K in keyof typeof ACTIVITY_DIGEST_LIMITS]: number;
};

/** The workspaces a digest covers, in the order ties are broken. Product fact. */
export const DIGEST_WORKSPACES = [
  'grants',
  'phil',
  'donors',
  'financials',
  'programs',
  'events',
] as const;
export type DigestWorkspace = (typeof DIGEST_WORKSPACES)[number];

/**
 * Recurring-gift states that mean a gift stopped without the donor choosing to
 * stop it (a card expired, a payment failed). A deliberate cancel is not lapsed.
 */
export const LAPSED_SERIES_STATUSES: readonly string[] = [
  'lapsed',
  'past_due',
  'failed',
  'expired',
  'unpaid',
];

/** How far ahead an open grant deadline counts as coming up. Product fact. */
export const DEADLINE_LOOKAHEAD_DAYS = 14;
/** How far ahead a scheduled event counts as coming up. Product fact. */
export const EVENT_LOOKAHEAD_DAYS = 7;

export interface DigestSectionRow {
  id: string;
  title: string;
  status: string;
  assigneeId: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  updatedAt: string;
}

export interface DigestMilestoneRow {
  id: string;
  title: string;
  dueDate: string;
  ownerId: string | null;
}

export interface DigestWorkItemRow {
  id: string;
  title: string;
  requestedBy: string | null;
  createdAt: string;
  executedAt: string | null;
}

export interface DigestGiftRow {
  id: string;
  amount: number;
  currency: string | null;
  createdAt: string;
  /** Null when the gift is anonymous or carries no name. */
  donorName: string | null;
}

export interface DigestStampedRow {
  id: string;
  at: string;
  /** The teammate who did it, when the row says. */
  by: string | null;
}

export interface DigestTransactionRow {
  id: string;
  createdAt: string;
  category: string | null;
}

export interface DigestEventRow {
  id: string;
  title: string;
  eventDate: string;
  closedOutAt: string | null;
}

/** One source as read: its rows and whether the read cap cut it short. */
export interface DigestSource<T> {
  rows: T[];
  capped: boolean;
}

export interface DigestRaw {
  /** Grant sections changed since the widest window began. */
  sections: DigestSource<DigestSectionRow>;
  /** Grant sections in review that are assigned to the asker (current state). */
  waitingSections: DigestSource<DigestSectionRow>;
  /** Open grant deadlines inside `DEADLINE_LOOKAHEAD_DAYS` (current state). */
  deadlines: DigestSource<DigestMilestoneRow>;
  /** Phil's staged actions waiting on the asker's approval (current state). */
  approvals: DigestSource<DigestWorkItemRow>;
  /** Phil's approved actions that ran since the widest window began. */
  executed: DigestSource<DigestWorkItemRow>;
  gifts: DigestSource<DigestGiftRow>;
  lapsedSeries: DigestSource<DigestStampedRow>;
  transactions: DigestSource<DigestTransactionRow>;
  services: DigestSource<DigestStampedRow>;
  events: DigestSource<DigestEventRow>;
  /** Teammate names by profile id, for the people the rows above name. */
  teammates: Readonly<Record<string, string>>;
}

export interface ActivityDigestQuery {
  nonprofitId: string;
  /** The asker. Null reads nothing that is "waiting on you". */
  userId: string | null;
  /** Start of the widest window. */
  since: Date;
  now: Date;
  /** Only these workspaces are read. Decided from the asker's access, never widened. */
  readable: ReadonlySet<DigestWorkspace>;
}

export interface ActivityDigestPort {
  load(query: ActivityDigestQuery): Promise<DigestRaw>;
}

export function emptySource<T>(): DigestSource<T> {
  return { rows: [], capped: false };
}

export function emptyDigestRaw(): DigestRaw {
  return {
    sections: emptySource(),
    waitingSections: emptySource(),
    deadlines: emptySource(),
    approvals: emptySource(),
    executed: emptySource(),
    gifts: emptySource(),
    lapsedSeries: emptySource(),
    transactions: emptySource(),
    services: emptySource(),
    events: emptySource(),
    teammates: {},
  };
}
