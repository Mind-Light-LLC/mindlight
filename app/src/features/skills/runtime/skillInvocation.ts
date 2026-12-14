/**
 * @module features/skills/runtime/skillInvocation
 *
 * Routes a chosen skill to the right surface. This layer is thin on purpose:
 *   - read skills route to the relevant workspace view, or hand off to Phil
 *   - write skills draft a phil_work_items approval via assistantActions.execute
 *
 * It does NOT reimplement governance. Writes go through the existing
 * `assistantActions` draft path (no executeImmediately / skipApproval), which
 * creates the work item and resolves the approval route. Read routing reuses
 * the existing Phil UI action bus and `open-phil` event consumed by the
 * dashboard shell.
 */
import { assistantActions } from '@api';
import { dispatchDashboardTabNavigation } from '@features/phil';
import type { SkillEntry, SkillInvocationContext, SkillInvocationResult } from '../types';

/** Options for how the runtime delivers a skill's surface. */
export type InvokeSkillOptions = {
  /**
   * How Phil-bound skills are delivered. 'open-panel' (default) dispatches the
   * shell `open-phil` event so the Phil workspace opens with the prompt.
   * 'defer' skips the event and only returns `{ kind: 'phil', prompt }` so the
   * caller can run the prompt through its own Phil surface (e.g. a team chat
   * channel reply). Governance is identical either way.
   */
  philHandoff?: 'open-panel' | 'defer';
};

/** Capability domain -> workspace dashboard tab (modeKey) for read routing. */
const DOMAIN_TO_TAB: Record<string, string> = {
  programs: 'programs',
  finance: 'financials',
  donors: 'donors',
  grants: 'grants',
  campaigns: 'campaigns',
  events: 'events',
  discovery: 'discovery-map',
};

/** Seed Phil with a prompt via the shell `open-phil` event. */
function handoffToPhil(
  prompt: string,
  philHandoff: InvokeSkillOptions['philHandoff'],
): SkillInvocationResult {
  if (philHandoff !== 'defer' && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('open-phil', {
        detail: { prompt, modeKey: 'phil' },
      }),
    );
  }
  return { kind: 'phil', prompt };
}

/**
 * Invoke a skill. Read skills route to a view (or Phil); write skills draft a
 * work item through assistantActions when an action name exists, otherwise hand
 * off to Phil to gather inputs and route through governance.
 */
export async function invokeSkill(
  skill: SkillEntry,
  ctx: SkillInvocationContext,
  options: InvokeSkillOptions = {},
): Promise<SkillInvocationResult> {
  if (skill.access === 'read') {
    const tab = DOMAIN_TO_TAB[skill.domain];
    if (tab) {
      dispatchDashboardTabNavigation(tab, `Open ${skill.label}`);
      return { kind: 'route', modeKey: tab };
    }
    return handoffToPhil(
      `Run the "${skill.label}" skill for my organization.`,
      options.philHandoff,
    );
  }

  // Write skill.
  if (!ctx.nonprofitId) {
    return {
      kind: 'unavailable',
      message: 'Select an organization workspace to run write skills.',
    };
  }

  if (!skill.actionName) {
    // No direct assistantActions handler: Phil collects inputs and routes the
    // write through the governance gate (work item) itself.
    return handoffToPhil(
      `Help me run the "${skill.label}" skill. Confirm the change before applying it.`,
      options.philHandoff,
    );
  }

  const result = await assistantActions.execute(
    skill.actionName,
    {},
    ctx.nonprofitId,
    ctx.userId ? { userId: ctx.userId } : {},
    // No executeImmediately / skipApproval: this drafts a phil_work_items row
    // for approval rather than committing the write.
  );

  return {
    kind: 'work_item_draft',
    success: result.success,
    message: result.message,
  };
}
