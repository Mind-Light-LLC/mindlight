import { GRANT_SPEND_CONTRACT } from './contracts.generated.ts'; /**
 * Phil grant_spend skill (Edge / Deno runtime).
 *
 * A `read_only`, deterministic, CITE-OR-STRIP skill that answers "where is our grant
 * funding going" from `grant_allocations` joined to `nonprofit_grants` with the
 * spend-to-date rolled from `financial_transactions`. It makes NO model call.
 *
 * Cite-or-strip is MANDATORY and strict: every dollar figure the skill states must
 * trace to a `grant_allocations` row. A figure it cannot trace is STRIPPED, never
 * emitted; if nothing is traceable it abstains rather than emit an untraced total.
 * Contract `allowedCitationKinds: ['grant_allocation']` gates this at the loop
 * evidence layer.
 *
 * Empty-state discipline: with no allocations the skill abstains (recoverable) with a
 * clear "no data yet" message, never a fabricated zero. The result exposes the
 * confidence-cascade signals on the draftAction mirror; this wave builds NO routing
 * on them.
 *
 * All I/O is behind the injected `GrantSpendPort`; the body is pure mapping. Consumes
 * the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
 * Copy uses "finances / funding / spending", never "money".
 */

import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  GRANT_SPEND_EMPTY_TEXT,
  GRANT_SPEND_FAILED_TEXT,
  matchesGrantSpendIntent,
  renderGrantSpendText,
  rollUpAllocations,
  type GrantSpendResult,
} from './grantSpend.io.ts';
import {
  GrantSpendPortError,
  type AllocationSpendRow,
  type GrantSpendPort,
} from './grantSpend.port.ts';

/** The single factual claim this skill makes: "this is where the grant funding went". */
const GRANT_SPEND_CLAIM = 'grant_spend';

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

/** The confidence-cascade signals the draftAction carries (no routing built here). */
function cascadeResult(
  rollup: GrantSpendResult['rollup'],
  rows: readonly AllocationSpendRow[],
): GrantSpendResult {
  const traced = rows.filter((r) => r.hasTracedSpend).length;
  return {
    rollup,
    schemaValid: true,
    provenanceCoverage: rows.length > 0 ? traced / rows.length : 0,
    rowsConsidered: rows.length,
  };
}

/**
 * The grant_spend read-only skill, parameterized by an injected port. The port owns
 * the read; the body is pure cite-or-strip rollup and never reaches the provider.
 */
export function createGrantSpendSkill(port: GrantSpendPort): Skill {
  return {
    contract: GRANT_SPEND_CONTRACT,

    // Pure predicate: a grant-funding SPEND question, standing down for grant discovery
    // (which routes to grant_search). No I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesGrantSpendIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      let rows: AllocationSpendRow[];
      try {
        rows = await port.loadAllocationSpend({ nonprofitId });
      } catch (err) {
        if (err instanceof GrantSpendPortError) return abstainDraft(GRANT_SPEND_FAILED_TEXT);
        throw err;
      }

      const rollup = rollUpAllocations(rows);
      const result = cascadeResult(rollup, rows);

      // No traceable allocation figure: honest abstain, never an untraced total.
      if (!rollup) return abstainDraft(GRANT_SPEND_EMPTY_TEXT, true);

      return {
        text: renderGrantSpendText(rollup),
        reasoningSummary: null,
        citations: rollup.citations,
        assertedClaims: [GRANT_SPEND_CLAIM],
        taskActions: [],
        draftAction: {
          kind: 'grant_spend',
          signals: {
            schemaValid: result.schemaValid,
            provenanceCoverage: result.provenanceCoverage,
            rowsConsidered: result.rowsConsidered,
          },
        },
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
      });
    },
  };
}
