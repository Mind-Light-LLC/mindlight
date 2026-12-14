/**
 * Trial balance ingest: fetch one period's TrialBalance report, parse it, and
 * store it as an immutable set of account-level debits and credits.
 *
 * Kept out of QuickBooksAdapter.ts (already well past the file-size target) and
 * written against an injected `fetchReport` so the whole path is testable
 * without OAuth or network (tests/trial-balance-sync.test.ts).
 *
 * Two rules this module holds to, both of which exist so a board never acts on a
 * number the ledger does not support:
 *
 *  1. An unbalanced trial balance is STORED but never blessed. Refusing to write
 *     it would leave the user staring at an empty screen with no way to find out
 *     which account is wrong. Instead the lines land, the period stays `draft`,
 *     and `balanced: false` plus a stated gap travel back. The statement engine
 *     (Slice 3) refuses to derive anything from an unbalanced period.
 *  2. A closed or locked period is never overwritten. The database trigger that
 *     enforces this is Slice 2; this is the application-level guard that stops
 *     the common case in the meantime.
 */
import {
  canonicalizeForHash,
  parseTrialBalanceReport,
  type TrialBalanceParse,
} from '../mappers/trialBalance.ts';
import {
  isMutable,
  resyncRefusalReason,
  type PeriodStatus,
} from '../../finance/periodTransitions.ts';

export interface TrialBalancePeriod {
  /** ISO date, inclusive. */
  start: string;
  /** ISO date, inclusive. */
  end: string;
  fiscalYear?: number;
}

export interface TrialBalanceSyncDeps {
  // deno-lint-ignore no-explicit-any
  supabase: any;
  nonprofitId: string;
  connectorId: string;
  runId: string;
  /** Injected so the sync path is testable without OAuth or network. */
  fetchReport: (period: TrialBalancePeriod) => Promise<unknown>;
  now: () => string;
  source?: string;
}

export interface TrialBalanceSyncResult {
  periodId: string | null;
  linesUpserted: number;
  accountsResolved: number;
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
  reportHash: string;
  /** Everything that could not be read or was refused, stated plainly. */
  gaps: string[];
  skipped: boolean;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Load any existing period row for this exact range. */
async function findPeriod(deps: TrialBalanceSyncDeps, period: TrialBalancePeriod) {
  const { data } = await deps.supabase
    .from('fiscal_periods')
    .select('id, status')
    .eq('nonprofit_id', deps.nonprofitId)
    .eq('period_start', period.start)
    .eq('period_end', period.end)
    .maybeSingle();
  return data ?? null;
}

/**
 * Map provider account id -> chart_of_accounts.id for this org, so each trial
 * balance line can be joined to its classification (function_type / fund_type).
 * Lines whose account has not synced yet resolve to null and are reported.
 */
async function loadAccountMap(
  deps: TrialBalanceSyncDeps,
  source: string,
): Promise<Map<string, string>> {
  const { data } = await deps.supabase
    .from('chart_of_accounts')
    .select('id, external_id')
    .eq('nonprofit_id', deps.nonprofitId)
    .eq('source', source);

  const map = new Map<string, string>();
  for (const row of data ?? []) {
    if (row?.external_id) map.set(String(row.external_id), row.id);
  }
  return map;
}

function emptyResult(gaps: string[], skipped: boolean): TrialBalanceSyncResult {
  return {
    periodId: null,
    linesUpserted: 0,
    accountsResolved: 0,
    balanced: false,
    totalDebit: 0,
    totalCredit: 0,
    reportHash: '',
    gaps,
    skipped,
  };
}

export async function syncTrialBalance(
  deps: TrialBalanceSyncDeps,
  period: TrialBalancePeriod,
): Promise<TrialBalanceSyncResult> {
  const source = deps.source ?? 'quickbooks';

  // Rule 2: never overwrite a period the org has closed or locked. The database
  // trigger is the enforcement point (Slice 2); this refuses earlier so the
  // caller gets a sentence rather than a constraint violation.
  const existing = await findPeriod(deps, period);
  if (existing && !isMutable(existing.status)) {
    return emptyResult([resyncRefusalReason(existing.status as PeriodStatus)], true);
  }

  const parsed: TrialBalanceParse = parseTrialBalanceReport(await deps.fetchReport(period));
  const reportHash = await sha256Hex(canonicalizeForHash(parsed));
  const gaps = [...parsed.gaps];

  // The report's own header is authoritative over the range we asked for: if the
  // provider clamped the period, storing our requested range would mislabel the
  // figures. Say so rather than silently relabeling.
  if (parsed.period_end && parsed.period_end !== period.end) {
    gaps.push(
      `The report covers ${parsed.period_start ?? '?'} to ${parsed.period_end}, not the ` +
        `${period.start} to ${period.end} that was requested.`,
    );
  }

  const { data: periodRow, error: periodErr } = await deps.supabase
    .from('fiscal_periods')
    .upsert(
      {
        nonprofit_id: deps.nonprofitId,
        period_start: period.start,
        period_end: period.end,
        fiscal_year: period.fiscalYear ?? null,
        // Ingest never closes a period. Closing is a deliberate act by the org.
        status: 'draft',
        source,
        updated_at: deps.now(),
      },
      { onConflict: 'nonprofit_id, period_start, period_end' },
    )
    .select('id')
    .single();

  if (periodErr || !periodRow?.id) {
    return emptyResult(
      [
        ...gaps,
        `The fiscal period could not be written: ${periodErr?.message ?? 'unknown error'}.`,
      ],
      false,
    );
  }

  const accountMap = await loadAccountMap(deps, source);
  let accountsResolved = 0;

  const rows = parsed.lines.map((line) => {
    const accountId = accountMap.get(line.account_external_id) ?? null;
    if (accountId) accountsResolved += 1;
    return {
      nonprofit_id: deps.nonprofitId,
      period_id: periodRow.id,
      account_id: accountId,
      account_external_id: line.account_external_id,
      account_name: line.account_name,
      debit: line.debit,
      credit: line.credit,
      source,
      source_report_hash: reportHash,
      last_sync_run_id: deps.runId,
      updated_at: deps.now(),
    };
  });

  if (rows.length > 0) {
    const { error: lineErr } = await deps.supabase
      .from('trial_balance_lines')
      .upsert(rows, { onConflict: 'period_id, account_external_id' });
    if (lineErr) {
      return emptyResult(
        [...gaps, `Trial balance lines could not be written: ${lineErr.message}.`],
        false,
      );
    }
  }

  const unresolved = rows.length - accountsResolved;
  if (unresolved > 0) {
    gaps.push(
      `${unresolved} of ${rows.length} account(s) on this trial balance are not in the synced ` +
        'chart of accounts, so they carry no program / management / fundraising classification. ' +
        'Resync the chart of accounts, then run this period again.',
    );
  }

  return {
    periodId: periodRow.id,
    linesUpserted: rows.length,
    accountsResolved,
    balanced: parsed.balanced,
    totalDebit: parsed.total_debit,
    totalCredit: parsed.total_credit,
    reportHash,
    gaps,
    skipped: false,
  };
}
