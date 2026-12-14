import { FUNCTIONAL_EXPENSE_CONTRACT } from './contracts.generated.ts'; /**
 * Phil functional_expense skill (Edge / Deno runtime).
 *
 * A `read_only`, deterministic skill that answers "are we ready for the 990" by
 * splitting expense spending into program / management / fundraising from the
 * `function_type` tag on `financial_transactions`. It makes NO model call.
 *
 * Honesty invariants:
 *   - the split is computed from TAGGED rows only; it NEVER applies the src 75/15/10
 *     heuristic (that would fabricate a split),
 *   - tagged coverage is a first-class number; below `COVERAGE_THRESHOLD` the skill
 *     returns the honest low-coverage state instead of a misleading split,
 *   - with no expense data at all it abstains (recoverable) with a "no data yet"
 *     message, never a fabricated zero.
 *
 * The single factual claim (`functional_split`) is cited with `transaction` citations
 * to representative TAGGED rows. The result exposes the confidence-cascade signals on
 * the draftAction mirror; this wave builds NO routing on them.
 *
 * All I/O is behind the injected `FunctionalExpensePort`; the body is pure mapping.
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
  computeFunctionalSplit,
  FUNCTIONAL_EMPTY_TEXT,
  FUNCTIONAL_FAILED_TEXT,
  matchesFunctionalExpenseIntent,
  renderFunctionalSplitText,
  renderLowCoverageText,
  type FunctionalExpenseResult,
  type FunctionalSplit,
} from './functionalExpense.io.ts';
import {
  FunctionalExpensePortError,
  type FunctionalExpensePort,
  type FunctionalTxnRow,
} from './functionalExpense.port.ts';
import { buildFinanceSurfaceBlock, financeNavigateAction } from './financeWorkplace.io.ts';

/** The single factual claim this skill makes: "this is the org's functional split". */
const FUNCTIONAL_SPLIT_CLAIM = 'functional_split';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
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

/** Build the `transaction` citations for the split's representative tagged rows. */
function splitCitations(split: FunctionalSplit): PhilV3Citation[] {
  return split.citedTransactionIds.map((id) => ({
    kind: 'transaction',
    transactionId: id,
    field: 'function_type',
  }));
}

/** The confidence-cascade signals the draftAction carries (no routing built here). */
function cascadeResult(
  split: FunctionalSplit | null,
  rowsConsidered: number,
): FunctionalExpenseResult {
  return {
    split,
    schemaValid: true,
    provenanceCoverage: split ? split.coverage : 0,
    rowsConsidered,
  };
}

/**
 * The functional_expense read-only skill, parameterized by an injected port. The port
 * owns the read; the body is pure split math and never reaches the provider.
 */
export function createFunctionalExpenseSkill(port: FunctionalExpensePort): Skill {
  return {
    contract: FUNCTIONAL_EXPENSE_CONTRACT,

    // Pure predicate: a 990 / functional-split question. No I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesFunctionalExpenseIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      let rows: FunctionalTxnRow[];
      try {
        rows = await port.loadFunctionTypeRows({ nonprofitId });
      } catch (err) {
        if (err instanceof FunctionalExpensePortError) return abstainDraft(FUNCTIONAL_FAILED_TEXT);
        throw err;
      }

      const split = computeFunctionalSplit(rows);
      const result = cascadeResult(split, rows.length);

      // No expenses at all: honest empty state, never a fabricated zero.
      if (!split) return abstainDraft(FUNCTIONAL_EMPTY_TEXT, true);

      // Low tagged coverage: report the honest low-coverage state; do NOT extrapolate a
      // split from partial tags, and never fall back to a 75/15/10 heuristic.
      if (split.belowThreshold) return abstainDraft(renderLowCoverageText(split), true);

      const citations = splitCitations(split);
      // Evidence-first: without a citable tagged row the split cannot be grounded.
      if (citations.length === 0) return abstainDraft(FUNCTIONAL_EMPTY_TEXT, true);

      const target = Math.round(split.taggedTotalUsd) || 1;
      const narrativeText = renderFunctionalSplitText(split);
      const blocks = [
        buildFinanceSurfaceBlock({
          title: '990 functional split',
          prose: narrativeText,
          metrics: [
            {
              id: 'm_program',
              label: 'Program',
              binding: 'stats.program',
              unit: 'USD',
              icon: 'chart',
            },
            {
              id: 'm_mgmt',
              label: 'Management',
              binding: 'stats.management',
              unit: 'USD',
              icon: 'box',
            },
            {
              id: 'm_fund',
              label: 'Fundraising',
              binding: 'stats.fundraising',
              unit: 'USD',
              icon: 'dollar',
            },
          ],
          bars: [
            {
              id: 'bar_program',
              label: 'Program',
              valueBinding: 'stats.program',
              targetBinding: 'stats.target',
            },
            {
              id: 'bar_mgmt',
              label: 'Management',
              valueBinding: 'stats.management',
              targetBinding: 'stats.target',
            },
            {
              id: 'bar_fund',
              label: 'Fundraising',
              valueBinding: 'stats.fundraising',
              targetBinding: 'stats.target',
            },
          ],
          data: {
            stats: {
              program: Math.round(split.programUsd),
              management: Math.round(split.managementUsd),
              fundraising: Math.round(split.fundraisingUsd),
              target,
            },
          },
          citations,
        }),
      ];

      return {
        text: narrativeText,
        reasoningSummary: null,
        citations,
        assertedClaims: [FUNCTIONAL_SPLIT_CLAIM],
        taskActions: [financeNavigateAction('financials:tax', 'Open Finance › Tax & 990')],
        draftAction: {
          kind: 'functional_expense',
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
