/**
 * The sub-agent registry: the list of named agents the parent Phil may hand
 * off to. It ships EMPTY on purpose; the shared layer lands first and each
 * agent lands in its own cell.
 *
 * HOW A LATER CELL ADDS AN AGENT (the whole contract):
 *   1. Create `agents/<name>/spec.ts` exporting `export const spec: SubAgentSpec`
 *      (id, label "Phil <Name>", toolName `delegate_to_<name>`, a careful
 *      description, identity, taskRules, the tools it may use BY NAME, tier,
 *      budget, deadlineMs), with its own tests and eval cases.
 *   2. Add ONE line to `agents/catalog.ts`:
 *        export { spec as <name> } from './<name>/spec.ts';
 * That is the only shared-file edit an agent needs. This file, the delegate
 * tool, the nested loop, the collector, the envelope field and the receipt line
 * all read the spec. The runtime still offers nothing until
 * `PHIL_SUBAGENTS_ENABLED` is `1` / `true`.
 *
 * A spec never grants a tool. It names tools, and the nested loop gets only
 * those names out of the FULL pool the parent turn built and gated (membership,
 * autonomy leash, kill switches, specialist flag) BEFORE ownership is applied
 * (see runSubAgent.ts). Naming a tool also makes the agent OWN it: while the
 * flag is on and the agent's delegate is offered, the parent's OWN offer drops
 * every owned tool and carries `delegate_to_<name>` instead, so the domain job
 * has to go through the agent's rules. A tool several agents name leaves the
 * parent and stays with each of them; a few general reads stay with the parent
 * too. The whole rule lives in toolOwnership.ts.
 * No `any`, no em dashes.
 */

import * as catalog from './catalog.ts';
import type { SubAgentSpec } from './types.ts';

const stringList = (value: unknown): boolean =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/** Structural check, so a stray non-spec export in the catalog is ignored, not offered. */
export function isSubAgentSpec(value: unknown): value is SubAgentSpec {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.label === 'string' &&
    typeof v.toolName === 'string' &&
    typeof v.description === 'string' &&
    typeof v.identity === 'string' &&
    typeof v.taskRules === 'string' &&
    stringList(v.readCapabilities) &&
    stringList(v.specialistSkills) &&
    stringList(v.stagedSkills) &&
    stringList(v.actionCapabilities) &&
    typeof v.deadlineMs === 'number' &&
    (v.requiresToolEvidence === undefined || typeof v.requiresToolEvidence === 'boolean')
  );
}

/** Every registered sub-agent, in catalog (export-name) order. */
export const SUB_AGENTS: readonly SubAgentSpec[] = Object.freeze(
  Object.values(catalog as Record<string, unknown>).filter(isSubAgentSpec),
);
