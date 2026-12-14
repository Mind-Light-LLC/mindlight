/**
 * What a single money event can say about itself: the path it took, and what
 * has happened to it.
 *
 * Two questions a director actually asks about a row, and neither is answerable
 * from the row as it renders in a list:
 *
 *   "What is this money allowed to do, and what did it pay for?"  -> the PATH
 *   "Who touched this, and when?"                                 -> the HISTORY
 *
 * ## Every step is a row fact or an open question
 *
 * A path step is either KNOWN, with a value read off the transaction, or OPEN,
 * with the question stated. It is never guessed. An expense with no
 * `function_type` shows "Function: not set yet" rather than defaulting to
 * Programs, because Programs is the number a 990 reports and the one an auditor
 * checks first: a default there is a misstatement with a filing consequence.
 *
 * ## The history never invents an actor
 *
 * `approved_by` and similar columns hold a uuid. Without a profile join this
 * module cannot name a person, so it reports the EVENT and says the actor is
 * unresolved rather than printing a uuid at somebody or, worse, attributing the
 * action to the current user. A timeline that names the wrong person is worse
 * than one that names nobody.
 */

export interface TxnObjectLike {
  id?: string | null;
  amount?: number | string | null;
  description?: string | null;
  transaction_date?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  source?: string | null;
  /** Coding */
  program_id?: string | null;
  program_area?: string | null;
  function_type?: string | null;
  fund_type?: string | null;
  category?: string | null;
  /** Evidence */
  receipt_url?: string | null;
  /** Matching */
  match_kind?: string | null;
  matched_at?: string | null;
  /** Approval and reconciliation */
  approved_by?: string | null;
  approved_at?: string | null;
  reconciled_at?: string | null;
  /** Payee, such as it is today. */
  vendor_name?: string | null;
}

export type PathStepKey = 'source' | 'fund' | 'program' | 'function' | 'payee';

export interface PathStep {
  key: PathStepKey;
  /** What this step is called, for the reader. */
  label: string;
  /** The value, when the row carries one. */
  value: string | null;
  /** The question, when it does not. Always phrased as something to DO. */
  open: string | null;
}

const FUND_LABEL: Record<string, string> = {
  unrestricted: 'Unrestricted',
  temporarily_restricted: 'Donor restricted',
  permanently_restricted: 'Endowment',
};

const FUNCTION_LABEL: Record<string, string> = {
  program: 'Program',
  management: 'Management',
  fundraising: 'Fundraising',
};

const SOURCE_LABEL: Record<string, string> = {
  plaid: 'Bank feed',
  stripe: 'Stripe',
  quickbooks: 'QuickBooks',
  manual: 'Entered by hand',
};

const clean = (v: string | null | undefined): string | null => {
  const s = (v ?? '').trim();
  return s ? s : null;
};

const titleise = (v: string): string =>
  v.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/**
 * The path, left to right. Always five steps: a missing one is shown as an open
 * question rather than dropped, because a gap the reader cannot see is a gap
 * nobody closes.
 */
export function buildTxnPath(
  txn: TxnObjectLike,
  programName?: (id: string) => string | null,
): PathStep[] {
  const source = clean(txn.source);
  const fund = clean(txn.fund_type);
  const programId = clean(txn.program_id);
  const fn = clean(txn.function_type);
  const payee = clean(txn.vendor_name);

  const resolvedProgram = programId ? clean(programName?.(programId)) : null;

  return [
    {
      key: 'source',
      label: 'Source',
      value: source ? (SOURCE_LABEL[source.toLowerCase()] ?? titleise(source)) : null,
      open: source ? null : 'No source recorded',
    },
    {
      key: 'fund',
      label: 'Fund',
      value: fund ? (FUND_LABEL[fund.toLowerCase()] ?? titleise(fund)) : null,
      open: fund ? null : 'Set what this money may pay for',
    },
    {
      key: 'program',
      label: 'Program',
      // A program id with no resolvable name is NOT the same as no program: the
      // attribution exists and the lookup failed. Say which.
      value: resolvedProgram ?? (programId ? 'Program not found' : null),
      open: programId ? null : 'Attribute this to a program',
    },
    {
      key: 'function',
      label: 'Function',
      value: fn ? (FUNCTION_LABEL[fn.toLowerCase()] ?? titleise(fn)) : null,
      open: fn ? null : 'Code this program, management or fundraising',
    },
    {
      key: 'payee',
      label: 'Paid to',
      value: payee,
      open: payee ? null : 'No payee recorded',
    },
  ];
}

export type HistoryKind = 'imported' | 'matched' | 'approved' | 'reconciled' | 'edited';

export interface HistoryEvent {
  kind: HistoryKind;
  /** One sentence, past tense, addressed to the reader. */
  statement: string;
  at: string;
  /**
   * True when the row records that a PERSON did this but not which person.
   * The UI says "by someone on the team" rather than rendering an id.
   */
  actorUnresolved: boolean;
}

const parse = (v: string | null | undefined): number | null => {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

/**
 * The history, oldest first. Only events the row can actually evidence: every
 * entry is backed by a timestamp column that is set.
 */
export function buildTxnHistory(txn: TxnObjectLike): HistoryEvent[] {
  const events: HistoryEvent[] = [];

  const imported = txn.created_at;
  if (parse(imported)) {
    const src = clean(txn.source);
    events.push({
      kind: 'imported',
      statement: src
        ? `Arrived from ${SOURCE_LABEL[src.toLowerCase()] ?? titleise(src)}`
        : 'Recorded',
      at: imported as string,
      actorUnresolved: false,
    });
  }

  if (parse(txn.matched_at)) {
    const kind = clean(txn.match_kind);
    events.push({
      kind: 'matched',
      statement: kind ? `Matched to a ${titleise(kind).toLowerCase()}` : 'Matched',
      at: txn.matched_at as string,
      actorUnresolved: false,
    });
  }

  if (parse(txn.approved_at)) {
    events.push({
      kind: 'approved',
      statement: 'Approved',
      at: txn.approved_at as string,
      // The column holds an id, not a name. Naming the wrong person is worse
      // than naming nobody.
      actorUnresolved: Boolean(clean(txn.approved_by)),
    });
  }

  if (parse(txn.reconciled_at)) {
    events.push({
      kind: 'reconciled',
      statement: 'Reconciled against the bank',
      at: txn.reconciled_at as string,
      actorUnresolved: false,
    });
  }

  // An edit only earns a line when it is meaningfully after the import, so a
  // row written once does not claim it was later revised.
  const created = parse(txn.created_at);
  const updated = parse(txn.updated_at);
  if (updated && (!created || updated - created > 1000)) {
    events.push({
      kind: 'edited',
      statement: 'Last edited',
      at: txn.updated_at as string,
      actorUnresolved: false,
    });
  }

  return events.sort((a, b) => (parse(a.at) ?? 0) - (parse(b.at) ?? 0));
}

/** What still needs a person, derived from the path. Drives the row's chip. */
export function openQuestions(path: readonly PathStep[]): PathStep[] {
  return path.filter(
    (s) => s.open !== null && (s.key === 'fund' || s.key === 'program' || s.key === 'function'),
  );
}
