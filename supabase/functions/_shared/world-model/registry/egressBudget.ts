/**
 * Per-turn data egress budget for the capability registry (Edge / Deno runtime).
 *
 * THE GAP THIS CLOSES, and why the existing cap does not close it.
 *
 * `readToolPayload.boundReadPayload` already caps what reaches the MODEL: 25 rows
 * and 6000 characters per tool result. That control exists to protect the token
 * bill, and it does. It does not protect the DATA, for two reasons:
 *
 *   1. It runs AFTER the query. `donorReadCapabilities` asks Postgres for
 *      `.limit(5000)` donations and `.limit(5000)` contacts; 5000 rows cross the
 *      trust boundary into the function, and only then are 25 of them shown. The
 *      other 4975 were still read, still decrypted, still in memory.
 *   2. It is PER CALL. Every new tool call gets a fresh 25-row allowance, so a
 *      loop that calls one donor read twenty times with rotating filters extracts
 *      the whole table while every single call passes the payload cap cleanly.
 *
 * So the control that was missing is cumulative and per turn: how much of a
 * nonprofit's data may one agent turn pull out of the database in total, across
 * every capability it invokes. That is the number an exfiltration attempt moves
 * and a legitimate turn does not.
 *
 * WHAT TRIPPING MEANS. The breaker refuses the result that crossed the line
 * rather than returning it and complaining, because a budget that hands over the
 * rows it just objected to has not bounded anything. Once tripped, the turn's
 * remaining reads are refused BEFORE they reach the database, so a tripped turn
 * stops costing queries as well as stopping the leak.
 *
 * WHY THE DEFAULTS ARE WHERE THEY ARE. `DEFAULT_MAX_ROWS_PER_TURN` sits above
 * any single observed legitimate read and far below a table dump. It is
 * deliberately a CONFIG value and not a constant of nature: the right ceiling for
 * a 40-donor food bank and a 40,000-donor hospital foundation are different
 * numbers, and this file is the seam where that becomes per-plan rather than a
 * hardcode nobody can find.
 *
 * Pure except for the mutable counter it owns: no I/O, no clock, no provider, no
 * `any`, no em dashes.
 */

/**
 * Rows one turn may pull across ALL capability invocations.
 *
 * Chosen against the two live donor reads, which ask for up to 5000 rows each.
 * A turn that legitimately needs a donor roster reads it once; a turn that needs
 * it four times over is either looping or extracting. 2000 admits the first
 * comfortably and refuses the second.
 */
export const DEFAULT_MAX_ROWS_PER_TURN = 2000;

/**
 * Serialized bytes one turn may pull across ALL capability invocations.
 *
 * Rows alone are a poor proxy: one `crm_contacts` row with notes can outweigh
 * fifty `donations` rows. Both ceilings are enforced and either one trips.
 */
export const DEFAULT_MAX_BYTES_PER_TURN = 1_000_000;

/**
 * Rolling twenty-four-hour row ceiling for one user (`acted_for_profile_id`)
 * within an organization across all turns, headless runs, and MCP calls.
 *
 * A per-turn ceiling of 2000 rows stops a single turn from dumping a table,
 * but an agent swarm issuing a hundred turns in a row would still extract
 * 200,000 rows 2000 at a time. Five full donor scans in a day admits normal
 * staff analysis and stops multi-turn extraction.
 */
export const DEFAULT_MAX_DAILY_USER_ROWS = 10_000;

/**
 * Rolling twenty-four-hour row ceiling for an entire organization across all
 * seats, headless runs, and MCP keys combined.
 *
 * Stops a swarm that rotates across multiple compromised seats or API keys
 * within the same tenant from bypassing the per-user daily ceiling.
 */
export const DEFAULT_MAX_DAILY_ORG_ROWS = 25_000;

/** Rolling window length for daily egress accounting (twenty-four hours in ms). */
export const ROLLING_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Upper bound on audit rows scanned when seeding the rolling daily counter. */
const DAILY_AUDIT_SCAN_LIMIT = 5000;

/** Which ceiling or guard tripped the budget. */
export type EgressTripReason =
  'rows' | 'bytes' | 'daily_user_rows' | 'daily_org_rows' | 'daily_unavailable';

/** A turn's running egress total. Mutable by design; one instance per turn. */
export interface EgressBudget {
  readonly maxRows: number;
  readonly maxBytes: number;
  readonly maxDailyUserRows: number;
  readonly maxDailyOrgRows: number;
  rowsUsed: number;
  bytesUsed: number;
  /** Cumulative rows pulled by this user in the rolling daily window (prior turns + this turn). */
  dailyUserRowsUsed: number;
  /** Cumulative rows pulled across this org in the rolling daily window (prior turns + this turn). */
  dailyOrgRowsUsed: number;
  /** True once prior twenty-four-hour usage has been loaded from `phil_audit_logs` for this turn. */
  dailySeeded: boolean;
  /** Capability invocations charged so far, successful ones only. */
  calls: number;
  /** Once true, every further read in this turn is refused before the query. */
  tripped: boolean;
  /** Which ceiling tripped, for the audit trail. Null until tripped. */
  trippedBy: EgressTripReason | null;
  /** The capability whose result crossed the line. Null until tripped. */
  trippedOn: string | null;
}

/** Options for {@link createEgressBudget}. Ceilings default to the module constants. */
export interface EgressBudgetOptions {
  maxRows?: number;
  maxBytes?: number;
  maxDailyUserRows?: number;
  maxDailyOrgRows?: number;
}

/**
 * Start a fresh budget. Call ONCE per turn, in the read-context adapter, so every
 * capability the turn invokes shares one counter. A budget created per call would
 * reproduce exactly the per-call blindness this module exists to fix.
 */
export function createEgressBudget(options: EgressBudgetOptions = {}): EgressBudget {
  const maxRows =
    typeof options.maxRows === 'number' && options.maxRows > 0
      ? options.maxRows
      : DEFAULT_MAX_ROWS_PER_TURN;
  const maxBytes =
    typeof options.maxBytes === 'number' && options.maxBytes > 0
      ? options.maxBytes
      : DEFAULT_MAX_BYTES_PER_TURN;
  const maxDailyUserRows =
    typeof options.maxDailyUserRows === 'number' && options.maxDailyUserRows > 0
      ? options.maxDailyUserRows
      : Math.max(DEFAULT_MAX_DAILY_USER_ROWS, maxRows);
  const maxDailyOrgRows =
    typeof options.maxDailyOrgRows === 'number' && options.maxDailyOrgRows > 0
      ? options.maxDailyOrgRows
      : Math.max(DEFAULT_MAX_DAILY_ORG_ROWS, maxDailyUserRows);

  return {
    maxRows,
    maxBytes,
    maxDailyUserRows,
    maxDailyOrgRows,
    rowsUsed: 0,
    bytesUsed: 0,
    dailyUserRowsUsed: 0,
    dailyOrgRowsUsed: 0,
    dailySeeded: false,
    calls: 0,
    tripped: false,
    trippedBy: null,
    trippedOn: null,
  };
}

/**
 * Count the rows in one capability `data` bag.
 *
 * Capability results are not uniform: some return `{ donors: [...] }`, some
 * `{ count, attestations: [...] }`, some a single object. The rule is the
 * conservative one: sum the lengths of every top-level array, and charge a
 * scalar-only payload as one row. Undercounting is the failure that matters
 * here, so a shape this does not recognize costs at least one row rather than
 * zero.
 *
 * Nested arrays are NOT walked. A PostgREST embed (`grant_opportunity:...`)
 * rides along with its parent row and is charged through the byte ceiling, which
 * is what byte accounting is for.
 */
export function countRows(data: unknown): number {
  if (data === null || data === undefined) return 0;
  if (Array.isArray(data)) return data.length;
  if (typeof data !== 'object') return 1;

  let total = 0;
  let sawArray = false;
  for (const value of Object.values(data as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      sawArray = true;
      total += value.length;
    }
  }
  // An object with arrays that are all empty genuinely returned no rows.
  // An object with no arrays at all is a single record.
  return sawArray ? total : 1;
}

/** Serialized size in characters, or 0 when the value cannot be serialized. */
export function countBytes(data: unknown): number {
  if (data === null || data === undefined) return 0;
  try {
    return JSON.stringify(data)?.length ?? 0;
  } catch {
    // A circular payload cannot be measured. Charge nothing rather than Infinity:
    // no capability produces one, and tripping the breaker on an unmeasurable
    // value would turn a serialization bug into a workspace-wide read outage.
    return 0;
  }
}

/** The outcome of charging one capability result against the budget. */
export interface EgressCharge {
  /** False when this result crossed a ceiling and must NOT be returned. */
  readonly allowed: boolean;
  readonly rows: number;
  readonly bytes: number;
  /** Set when `allowed` is false. */
  readonly reason?: string;
}

/**
 * Charge one successful capability result to the turn budget.
 *
 * Mutates `budget`. Returns `allowed: false` when this result crossed a ceiling,
 * in which case the caller must discard the data and surface the refusal: the
 * charge is recorded either way so the audit trail shows what was attempted.
 */
export function chargeEgress(
  budget: EgressBudget,
  capabilityName: string,
  data: unknown,
): EgressCharge {
  const rows = countRows(data);
  const bytes = countBytes(data);

  budget.rowsUsed += rows;
  budget.bytesUsed += bytes;
  budget.dailyUserRowsUsed += rows;
  budget.dailyOrgRowsUsed += rows;
  budget.calls += 1;

  const overRows = budget.rowsUsed > budget.maxRows;
  const overBytes = budget.bytesUsed > budget.maxBytes;
  const overDailyUser = budget.dailyUserRowsUsed > budget.maxDailyUserRows;
  const overDailyOrg = budget.dailyOrgRowsUsed > budget.maxDailyOrgRows;

  if (!overRows && !overBytes && !overDailyUser && !overDailyOrg) {
    return { allowed: true, rows, bytes };
  }

  budget.tripped = true;
  budget.trippedBy = overRows
    ? 'rows'
    : overBytes
      ? 'bytes'
      : overDailyUser
        ? 'daily_user_rows'
        : 'daily_org_rows';
  budget.trippedOn = capabilityName;

  return {
    allowed: false,
    rows,
    bytes,
    reason: egressRefusalMessage(budget),
  };
}

/**
 * Input for seeding the rolling twenty-four-hour egress counters from `phil_audit_logs`.
 */
export interface DailyEgressSeedInput {
  readonly nonprofitId: string;
  readonly userId: string | null;
  readonly capabilityName: string;
  readonly nowMs?: number;
}

/**
 * Load the organization's and user's cumulative capability row reads over the
 * rolling twenty-four-hour window from `phil_audit_logs`.
 *
 * Runs at most ONCE per turn (`budget.dailySeeded`), right before the turn's
 * first capability handler executes. Subsequent capability calls in the same
 * turn accumulate in memory via `chargeEgress`.
 *
 * Fails closed (`trippedBy = 'daily_unavailable'`) when the audit table query
 * errors or throws, so database contention under swarm load cannot bypass the
 * daily ceiling. Minimal unit-test fakes that do not implement `.select` on
 * `phil_audit_logs` are marked seeded with zero prior rows.
 */
export async function seedDailyEgressFromAuditLogs(
  db: unknown,
  budget: EgressBudget,
  input: DailyEgressSeedInput,
): Promise<void> {
  if (budget.dailySeeded) return;

  const client = db as {
    from?: (table: string) => {
      select?: (columns: string) => unknown;
    };
  } | null;

  if (!client || typeof client.from !== 'function') {
    budget.dailySeeded = true;
    return;
  }

  let queryBuilder: ReturnType<NonNullable<typeof client.from>>;
  try {
    queryBuilder = client.from('phil_audit_logs');
  } catch {
    budget.dailySeeded = true;
    budget.tripped = true;
    budget.trippedBy = 'daily_unavailable';
    budget.trippedOn = input.capabilityName;
    return;
  }

  if (!queryBuilder || typeof queryBuilder.select !== 'function') {
    budget.dailySeeded = true;
    return;
  }

  try {
    const cutoffIso = new Date((input.nowMs ?? Date.now()) - ROLLING_DAILY_WINDOW_MS).toISOString();
    type FilterStep = {
      eq?: (col: string, val: unknown) => unknown;
      gte?: (col: string, val: unknown) => unknown;
      limit?: (count: number) => PromiseLike<{
        data: unknown[] | null;
        error: { message?: string } | null;
      }>;
    };
    const filterChain = queryBuilder.select('acted_for_profile_id, changes') as FilterStep;
    if (!filterChain || typeof filterChain.eq !== 'function') {
      budget.dailySeeded = true;
      return;
    }
    const afterOrg = filterChain.eq('nonprofit_id', input.nonprofitId) as FilterStep;
    const afterType = (
      typeof afterOrg?.eq === 'function' ? afterOrg.eq('resource_type', 'capability') : afterOrg
    ) as FilterStep;
    const afterOutcome = (
      typeof afterType?.eq === 'function' ? afterType.eq('outcome', 'ok') : afterType
    ) as FilterStep;
    const afterWindow = (
      typeof afterOutcome?.gte === 'function'
        ? afterOutcome.gte('created_at', cutoffIso)
        : afterOutcome
    ) as FilterStep;

    if (!afterWindow || typeof afterWindow.limit !== 'function') {
      budget.dailySeeded = true;
      return;
    }

    const { data, error } = await afterWindow.limit(DAILY_AUDIT_SCAN_LIMIT);
    if (error) {
      budget.dailySeeded = true;
      budget.tripped = true;
      budget.trippedBy = 'daily_unavailable';
      budget.trippedOn = input.capabilityName;
      return;
    }

    let userTotal = 0;
    let orgTotal = 0;
    for (const raw of data ?? []) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      const changes = row.changes;
      const rowCount =
        changes &&
        typeof changes === 'object' &&
        typeof (changes as Record<string, unknown>).rows === 'number' &&
        Number.isFinite((changes as Record<string, unknown>).rows) &&
        ((changes as Record<string, unknown>).rows as number) > 0
          ? ((changes as Record<string, unknown>).rows as number)
          : 0;
      if (rowCount === 0) continue;
      orgTotal += rowCount;
      if (input.userId && row.acted_for_profile_id === input.userId) {
        userTotal += rowCount;
      }
    }

    budget.dailyUserRowsUsed += userTotal;
    budget.dailyOrgRowsUsed += orgTotal;
    budget.dailySeeded = true;

    const overUser = Boolean(input.userId) && budget.dailyUserRowsUsed >= budget.maxDailyUserRows;
    const overOrg = budget.dailyOrgRowsUsed >= budget.maxDailyOrgRows;
    if (overUser || overOrg) {
      budget.tripped = true;
      budget.trippedBy = overUser ? 'daily_user_rows' : 'daily_org_rows';
      budget.trippedOn = input.capabilityName;
    }
  } catch {
    budget.dailySeeded = true;
    budget.tripped = true;
    budget.trippedBy = 'daily_unavailable';
    budget.trippedOn = input.capabilityName;
  }
}

/**
 * What the model is told when the breaker trips.
 *
 * Says the limit was reached and does NOT restate the org's data volume back to
 * the model, which would hand over a fact the refusal exists to withhold. It
 * also tells the model the honest thing to do next: narrow the question, rather
 * than retry the same read. Contains no digits so volume counts never leak.
 */
export function egressRefusalMessage(budget: EgressBudget): string {
  if (budget.trippedBy === 'daily_user_rows') {
    return (
      'Your account reached its daily record limit for reading workspace data, so this ' +
      'lookup was stopped. Ask a narrower question (a shorter date range, one ' +
      'program, or one campaign) or try again tomorrow.'
    );
  }
  if (budget.trippedBy === 'daily_org_rows') {
    return (
      'This workspace reached its daily record limit for reading workspace data, so this ' +
      'lookup was stopped. Ask a narrower question (a shorter date range, one ' +
      'program, or one campaign) or try again tomorrow.'
    );
  }
  if (budget.trippedBy === 'daily_unavailable') {
    return (
      'Workspace read budget verification is temporarily unavailable, so this ' +
      'lookup was stopped before reading data. Try again shortly with a narrower question.'
    );
  }
  const ceiling = budget.trippedBy === 'bytes' ? 'size' : 'record';
  return (
    `This turn reached its ${ceiling} limit for reading workspace data, so this ` +
    'lookup was stopped. Ask a narrower question (a shorter date range, one ' +
    'program, or one campaign) and it will run.'
  );
}

/**
 * True when the budget is spent and further reads must be refused before they
 * reach the database.
 */
export function isEgressExhausted(budget: EgressBudget | undefined): boolean {
  return budget?.tripped === true;
}
