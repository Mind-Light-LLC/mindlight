/**
 * Tool ownership: which tools the parent Phil gives up when named agents are on.
 *
 * WHY (2026-09-22). The live handoff eval scored 0 of 7 domain questions
 * delegated. The parent held every tool a sub-agent could use, so handing off
 * looked redundant to the model and it called list_grant_applications,
 * get_grant_spend or get_compliance_posture itself. When it goes direct the
 * agent's task rules and its `requiresToolEvidence` guard never run. So a tool
 * a spec names is OWNED by that agent, and the parent is offered the agent's
 * `delegate_to_*` tool instead of the tool.
 *
 * THE RULE.
 *   1. Only when delegate tools are actually offered this turn (the flag
 *      `PHIL_SUBAGENTS_ENABLED` is on, the skill passed a collector, and at
 *      least one spec produced a delegate). Otherwise the parent offer is
 *      returned untouched: the SAME arrays, byte-for-byte.
 *   2. A tool named by ANY offered agent (read verb, `specialist.<skill>`,
 *      `specialist.staged.<skill>`, or action capability) leaves the parent.
 *   3. SHARED OWNERSHIP. A tool named by more than one agent (list_funds,
 *      list_grant_allocations) leaves the parent too, and EVERY naming agent
 *      keeps it. Ownership is a set, not a single owner: the parent loses a tool
 *      as soon as any agent owns it, and no agent loses a tool to another.
 *   4. PARENT-RETAINED general reads. A few verbs an agent names are general
 *      workspace context rather than domain work (programs, work items, whether
 *      a system is connected). The parent keeps those even when an agent names
 *      them, and the agent still gets them too. Tools no agent names (org
 *      profile, donors, stewardship, mission, and the rest) stay with the parent.
 *
 * Sub-agents still draw from the FULL pool the parent would have held before
 * this filter (see runSubAgent.ts), so ownership changes only the parent's
 * OFFER. It never grants a tool: membership, the autonomy leash, kill switches
 * and the specialist flag have all run before either pool is built.
 *
 * Pure. No I/O, no `any`, no em dashes.
 */

import { attachGroundingReadPool } from '../agent/grounding.ts';
import type { AgentActionTool, AgentReadTool } from '../agent/types.ts';
import { admittedReadNames } from './runSubAgent.ts';
import type { SubAgentSpec } from './types.ts';

/**
 * General reads the parent keeps even when an agent names them. A domain fact
 * (what counts as general workspace context), not a model fact.
 */
export const PARENT_RETAINED_CAPABILITIES: ReadonlySet<string> = new Set([
  'list_active_programs',
  'get_program_detail',
  'list_open_work_items',
  'get_integration_status',
]);

/** Every capability name the given agents own, parent-retained reads excluded. */
export function ownedCapabilityNames(specs: readonly SubAgentSpec[]): Set<string> {
  const owned = new Set<string>();
  for (const spec of specs) {
    for (const name of admittedReadNames(spec)) owned.add(name);
    for (const name of spec.actionCapabilities) owned.add(name);
  }
  for (const name of PARENT_RETAINED_CAPABILITIES) owned.delete(name);
  return owned;
}

/** capability name -> the ids of every agent that owns it (shared tools list several). */
export function capabilityOwners(specs: readonly SubAgentSpec[]): Map<string, string[]> {
  const owned = ownedCapabilityNames(specs);
  const owners = new Map<string, string[]>();
  for (const spec of specs) {
    const names = new Set([...admittedReadNames(spec), ...spec.actionCapabilities]);
    for (const name of names) {
      if (!owned.has(name)) continue;
      owners.set(name, [...(owners.get(name) ?? []), spec.id]);
    }
  }
  return owners;
}

/** The specs whose delegate tool is actually in the offered set. */
export function offeredSpecs(
  specs: readonly SubAgentSpec[],
  delegateTools: readonly AgentReadTool[],
): SubAgentSpec[] {
  const offered = new Set(delegateTools.map((tool) => tool.capabilityName));
  return specs.filter((spec) => offered.has(`subagent.${spec.id}`));
}

/**
 * System guidance appended ONLY when delegate tools are offered: who the agents
 * are and that their jobs are handed off, not done by the parent. A turn with
 * no delegates never sees it.
 */
export function buildDelegationGuidance(specs: readonly SubAgentSpec[]): string {
  const lines = specs.map((spec) => `- ${spec.label}: call \`${spec.toolName}\``);
  return [
    'You work with named agents. Each one holds the records and tools for its own area, ' +
      'and you do not: hand its jobs to it with its delegate tool, passing every detail ' +
      'from the conversation in `request`, then relay its answer and say which agent did ' +
      'the work. When you relay, keep every bracketed marker the agent wrote ' +
      '([grant:<id>], [unknown:missing], and the rest) exactly as written, on the same ' +
      'sentence: those markers are its evidence, and a sentence that loses its marker is ' +
      'removed before the person sees it. Keep greetings, questions about you, and work ' +
      'no agent owns yourself.',
    ...lines,
  ].join('\n');
}

export interface ParentOffer {
  readTools: AgentReadTool[];
  actionTools: AgentActionTool[];
  /** Guidance to append to the parent task rules, or null when nothing is delegated. */
  guidance: string | null;
}

/**
 * The parent's offer for one turn. With no delegate tools the inputs come back
 * as-is (same references) and `guidance` is null, so a flag-off turn is
 * byte-identical. With delegates, owned tools leave the parent and the
 * delegates are appended after the parent's remaining reads.
 */
export function assembleParentOffer(args: {
  readTools: AgentReadTool[];
  actionTools: AgentActionTool[];
  delegateTools: readonly AgentReadTool[];
  specs: readonly SubAgentSpec[];
}): ParentOffer {
  const { readTools, actionTools, delegateTools } = args;
  if (delegateTools.length === 0) return { readTools, actionTools, guidance: null };
  const specs = offeredSpecs(args.specs, delegateTools);
  const owned = ownedCapabilityNames(specs);
  const parentReads = [...readTools.filter((t) => !owned.has(t.capabilityName)), ...delegateTools];
  return {
    readTools: attachGroundingReadPool(parentReads, readTools),
    actionTools: actionTools.filter((t) => !owned.has(t.capabilityName)),
    guidance: specs.length > 0 ? buildDelegationGuidance(specs) : null,
  };
}
