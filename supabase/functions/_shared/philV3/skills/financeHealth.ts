import { FINANCE_HEALTH_CONTRACT } from './contracts.generated.ts'; /**
 * Phil finance_health skill (Edge / Deno runtime).
 *
 * A `read_only`, deterministic skill that answers "how are our finances" with a
 * server-side replica of the dashboard `programCostSnapshot`: total spend in a
 * rolling window, the program vs overhead split, and the top program buckets, all
 * over `financial_transactions` scoped to the org. It makes NO model call (the
 * summary is deterministic structured text), so no model spend occurs.
 *
 * Empty-state discipline (the fix for the silent-empty finance bug): with no expense
 * data the skill abstains (recoverable) with a clear "connect / no data yet" message,
 * NEVER a fabricated or zero-implied-as-real figure.
 *
 * Every stated figure is grounded: the single factual claim (`finance_snapshot`) is
 * cited with `transaction` citations to representative rows the aggregation rolled
 * up. The result exposes the confidence-cascade signals (`schemaValid`,
 * `provenanceCoverage`, `rowsConsidered`) on the draftAction mirror; this wave builds
 * NO routing on them.
 *
 * All I/O is behind the injected `FinanceHealthPort`; the body is pure mapping.
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
 * dashes. Copy uses "finances / spending", never "money".
 */

import type {
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  computeFinanceSnapshot,
  FINANCE_HEALTH_EMPTY_TEXT,
  FINANCE_HEALTH_FAILED_TEXT,
  FINANCE_WINDOW_DAYS,
  matchesFinanceHealthIntent,
  renderFinanceHealthText,
  type FinanceHealthResult,
  type FinanceSnapshot,
} from './financeHealth.io.ts';
import {
  FinanceHealthPortError,
  type FinanceHealthPort,
  type FinanceTxnRow,
} from './financeHealth.port.ts';
import { buildFinanceSurfaceBlock, financeNavigateAction } from './financeWorkplace.io.ts';

/** The single factual claim this skill makes: "this is where the org's finances went". */
const FINANCE_SNAPSHOT_CLAIM = 'finance_snapshot';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Compute the inclusive window-start YYYY-MM-DD for the rolling window. */
function windowStartYmd(now: Date, windowDays: number): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const start = new Date(end);
  start.setDate(start.getDate() - windowDays + 1);
  return start.toISOString().slice(0, 10);
}

/** An abstain draft: zero citations, zero asserted claims; the loop emits `abstained`. */
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

/** Build the `transaction` citations for the snapshot's representative rows. */
function snapshotCitations(snapshot: FinanceSnapshot): PhilV3Citation[] {
  return snapshot.citedTransactionIds.map((id) => ({
    kind: 'transaction',
    transactionId: id,
    period: snapshot.windowStartYmd,
    field: 'amount',
  }));
}

/** The confidence-cascade signal payload the draftAction carries (no routing built here). */
function cascadeResult(
  snapshot: FinanceSnapshot | null,
  rows: readonly FinanceTxnRow[],
  rowsConsidered: number,
): FinanceHealthResult {
  const withId = rows.filter((r) => r.id.trim().length > 0).length;
  return {
    snapshot,
    schemaValid: true,
    provenanceCoverage: rows.length > 0 ? withId / rows.length : rowsConsidered === 0 ? 0 : 1,
    rowsConsidered,
  };
}

/**
 * The finance_health read-only skill, parameterized by an injected port. The port
 * owns the read; the body is pure aggregation and never reaches the provider.
 */
export function createFinanceHealthSkill(port: FinanceHealthPort): Skill {
  return {
    contract: FINANCE_HEALTH_CONTRACT,

    // Pure predicate: a general finances / spending-health question, standing down for
    // grant-funding, 990, and restricted-fund phrasings (those route to the specific
    // finance skills). No I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesFinanceHealthIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const sinceYmd = windowStartYmd(new Date(), FINANCE_WINDOW_DAYS);

      let rows: FinanceTxnRow[];
      try {
        rows = await port.loadExpenseTransactions({ nonprofitId, sinceYmd });
      } catch (err) {
        if (err instanceof FinanceHealthPortError) return abstainDraft(FINANCE_HEALTH_FAILED_TEXT);
        throw err;
      }

      const snapshot = computeFinanceSnapshot(rows, sinceYmd, FINANCE_WINDOW_DAYS);
      const result = cascadeResult(snapshot, rows, snapshot?.expenseTransactionCount ?? 0);

      // Empty data: honest "connect / no data yet" abstain (recoverable), never a zero.
      if (!snapshot) return abstainDraft(FINANCE_HEALTH_EMPTY_TEXT, true);

      const citations = snapshotCitations(snapshot);
      // Evidence-first: with no citable row the figure cannot be grounded, so abstain.
      if (citations.length === 0) return abstainDraft(FINANCE_HEALTH_EMPTY_TEXT, true);

      const top = snapshot.byProgramBucket
        .filter((b) => !b.label.toLowerCase().includes('unallocated'))
        .slice(0, 3);
      const bars = top.map((bucket, i) => ({
        id: `bar_${i}`,
        label: bucket.label.slice(0, 40),
        valueBinding: `bars.b${i}`,
        targetBinding: 'bars.target',
      }));
      const barData: Record<string, number> = { target: Math.round(snapshot.totalExpenseUsd) || 1 };
      top.forEach((bucket, i) => {
        barData[`b${i}`] = Math.round(bucket.totalUsd);
      });

      const narrativeText = renderFinanceHealthText(snapshot);
      const blocks = [
        buildFinanceSurfaceBlock({
          title: 'Finances snapshot',
          prose: narrativeText,
          metrics: [
            {
              id: 'm_total',
              label: 'Spend',
              binding: 'stats.total',
              unit: 'USD',
              icon: 'dollar',
            },
            {
              id: 'm_program',
              label: 'Program-tagged',
              binding: 'stats.program',
              unit: 'USD',
              icon: 'chart',
            },
            {
              id: 'm_overhead',
              label: 'Overhead / untagged',
              binding: 'stats.overhead',
              unit: 'USD',
              icon: 'box',
            },
          ],
          bars,
          data: {
            stats: {
              total: Math.round(snapshot.totalExpenseUsd),
              program: Math.round(snapshot.programDirectUsd),
              overhead: Math.round(snapshot.unallocatedUsd),
            },
            bars: barData,
          },
          citations,
        }),
      ];

      return {
        text: narrativeText,
        reasoningSummary: null,
        citations,
        assertedClaims: [FINANCE_SNAPSHOT_CLAIM],
        taskActions: [financeNavigateAction('financials:overview', 'Open Finance › Overview')],
        draftAction: {
          kind: 'finance_health',
          signals: {
            schemaValid: result.schemaValid,
            provenanceCoverage: result.provenanceCoverage,
            rowsConsidered: result.rowsConsidered,
          },
        },
        blocks,
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
      });
    },
  };
}
