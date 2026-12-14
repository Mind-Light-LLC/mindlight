/**
 * The structural tool-evidence check for sub-agents (Edge / Deno runtime).
 *
 * WHY THIS EXISTS. Phil Compliance's rule "never state a filing status, due
 * date or pass/fail no tool returned" and Phil Auditor's "every figure must come
 * from a tool result in this turn" lived only in prompt text. A model that
 * skipped every read and answered from recall would pass them straight through
 * to the person with a sub-agent's name on the receipt. This is the cheap
 * structural half: a spec that declares `requiresToolEvidence: true` gets an
 * honest abstain whenever its nested loop read nothing, whatever the model wrote.
 *
 * WHAT COUNTS AS A READ. A tool event whose name is one of the read tools the
 * nested loop was offered (by provider tool name or by capability name, because
 * the grounding stage reports capabilities), or any record the loop consulted.
 * An action stage is not a read: staging a change proves nothing was looked at.
 *
 * This is a DOMAIN fact (a verdict about an organization's filings or books
 * needs its records), not a model fact, so it is not a shim. Pure. No `any`, no
 * em dashes.
 */

import type { AgentReadTool } from '../agent/types.ts';
import type { SubAgentRun, SubAgentSpec } from './types.ts';

/** The honest text a sub-agent returns when it answered without reading anything. */
export const SUBAGENT_NO_EVIDENCE_TEXT = 'I could not read the records needed to answer this.';

/** Every name a read the nested loop was offered may be reported under. */
export function readToolNames(readTools: readonly AgentReadTool[]): Set<string> {
  const names = new Set<string>();
  for (const tool of readTools) {
    names.add(tool.tool.name);
    names.add(tool.capabilityName);
  }
  return names;
}

/** Whether the run read anything: a read tool call, or a record consulted. */
export function runReadEvidence(run: SubAgentRun, offeredReads: ReadonlySet<string>): boolean {
  if (run.recordsConsulted.length > 0) return true;
  return run.toolsCalled.some((name) => offeredReads.has(name));
}

/**
 * Apply the spec's evidence requirement to a finished run. Returns the run
 * unchanged (same object) when the spec does not require evidence, when the run
 * did not finish (a failure already reads as one), or when it read something.
 * Otherwise the model text is replaced by the honest abstain, and nothing it
 * staged or retrieved is handed up, because none of it rests on a record.
 */
export function enforceToolEvidence(
  spec: SubAgentSpec,
  run: SubAgentRun,
  offeredReads: ReadonlySet<string>,
): SubAgentRun {
  if (spec.requiresToolEvidence !== true) return run;
  const finished = run.stop === 'final' || run.stop === 'budget_finalized';
  if (!finished || runReadEvidence(run, offeredReads)) return run;
  return {
    ...run,
    text: SUBAGENT_NO_EVIDENCE_TEXT,
    stagedActions: [],
    retrieved: [],
    abstained: 'no_tool_evidence',
  };
}
