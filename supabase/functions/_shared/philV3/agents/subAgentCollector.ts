/**
 * The per-turn sub-agent collector (Edge / Deno runtime).
 *
 * The delegate tool is an `AgentReadTool`, so the parent loop only sees its
 * payload and `retrieved`. Everything else a nested loop produced (the governed
 * actions it staged, the reads it made, the tools it called, its usage, and who
 * it was) would die inside the tool. The assist skill creates this collector
 * before the parent loop and folds it after, exactly like the staged-specialist
 * collector.
 *
 * FIRST-WINS, for two reasons that are the same reason. The envelope has one
 * attribution slot and one staged-proposal path, so a turn in which two agents
 * both staged work would show a person one agent's name over another agent's
 * proposal. So: the first run that staged anything owns the staged slot, and a
 * later run's stages are refused (the tool tells the model); the first run that
 * finished owns the attribution, falling back to the first failed run only when
 * nothing finished, so a failure is reported rather than hidden.
 *
 * No I/O, no `any`, no em dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { MAX_RECORDS_CONSULTED, type RecordConsulted } from '../agent/recordsConsulted.ts';
import type { AwareTokenUsage, AwareTurnResult } from '../agent/types.ts';
import type { SubAgentAttribution, SubAgentRun } from './types.ts';

export interface SubAgentRecordOutcome {
  /** False when this run staged actions but an earlier run already owned the slot. */
  stagedAccepted: boolean;
}

export interface SubAgentCollector {
  readonly runs: readonly SubAgentRun[];
  /** The staged actions of the first run that staged any, else empty. */
  readonly stagedActions: readonly TaskActionV1[];
  /** Who the envelope credits, or null when no delegation ran this turn. */
  attribution(): SubAgentAttribution | null;
  /** Summed nested usage across every run, or null when none reported usage. */
  usage(): AwareTokenUsage | null;
  record(run: SubAgentRun): SubAgentRecordOutcome;
}

const finished = (run: SubAgentRun): boolean =>
  run.stop === 'final' || run.stop === 'budget_finalized';

export function createSubAgentCollector(): SubAgentCollector {
  const runs: SubAgentRun[] = [];
  let staged: TaskActionV1[] = [];
  return {
    get runs(): readonly SubAgentRun[] {
      return runs;
    },
    get stagedActions(): readonly TaskActionV1[] {
      return staged;
    },
    attribution(): SubAgentAttribution | null {
      const owner = runs.find(finished) ?? runs[0];
      if (!owner) return null;
      return {
        agent: owner.agent,
        label: owner.label,
        toolsCalled: [...owner.toolsCalled],
        recordsConsulted: owner.recordsConsulted.map((entry) => ({ ...entry })),
        stop: owner.stop,
      };
    },
    usage(): AwareTokenUsage | null {
      let seen = false;
      const sum: AwareTokenUsage = { prompt: 0, completion: 0, total: 0 };
      for (const run of runs) {
        if (!run.usage) continue;
        seen = true;
        sum.prompt += run.usage.prompt;
        sum.completion += run.usage.completion;
        sum.total += run.usage.total;
      }
      return seen ? sum : null;
    },
    record(run: SubAgentRun): SubAgentRecordOutcome {
      runs.push(run);
      if (run.stagedActions.length === 0) return { stagedAccepted: true };
      if (staged.length > 0) return { stagedAccepted: false };
      staged = [...run.stagedActions];
      return { stagedAccepted: true };
    },
  };
}

/**
 * Fold the collector into the parent loop's result, so the assist skill's
 * verifier, its staged-proposal check and its receipt all see the sub-agent's
 * work as part of the turn. Returns the result unchanged (same object) when no
 * delegation ran, which keeps a turn without sub-agents byte-identical.
 *
 * Usage is NOT added: the nested loop called the same metered provider, so
 * `meta.tokens` already counts it and adding it here would double it.
 */
export function foldSubAgentResult(
  result: AwareTurnResult,
  collector: SubAgentCollector,
): AwareTurnResult {
  if (collector.runs.length === 0) return result;
  const nestedReads: RecordConsulted[] = collector.runs.flatMap((run) => run.recordsConsulted);
  const recordsConsulted = [...(result.recordsConsulted ?? []), ...nestedReads].slice(
    0,
    MAX_RECORDS_CONSULTED,
  );
  return {
    ...result,
    stagedActions: [...result.stagedActions, ...collector.stagedActions],
    recordsConsulted,
  };
}
