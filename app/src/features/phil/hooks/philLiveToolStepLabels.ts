/**
 * Tool-class + friendly-label derivations for the live tool-step rows.
 *
 * Split out of `philLiveToolSteps.ts` so the reducer stays well under the
 * modularity cap: this sibling owns ONLY the pure derivations (`friendlyToolLabel`,
 * `failedToolLabel`, `philLiveToolStepText`, `deriveToolClass`). The copy itself
 * lives in `philLiveToolStepLabelTable.ts`, read from the Phil 3.5 Tools board.
 *
 * Phil 3.5 copy rules: sentence case; a running step is the -ing phrase with an
 * ellipsis ("Ranking your top donors…"); a finished step is the same words
 * without it; a failed step reads "Couldn't rank your top donors". An unmapped
 * tool never shows its raw name. Writes say an action is being prepared.
 * Everything else says Phil is checking the record.
 *
 * `toolClass` is derived 100% client-side from the tool name today, defaulting
 * to `read` for an unmapped name. The reducer ALSO honors an optional
 * `toolClass` field on the `tool_start` payload when the Edge sends one, so the
 * classification improves automatically once the Edge emits it (see
 * `applyToolStartFrame`). No `any`.
 */

import {
  PHIL_STEP_ACTION_LABEL,
  PHIL_STEP_TOOL_LABELS,
  PHIL_STEP_VERB_BASE,
} from './philLiveToolStepLabelTable';

/** The read / action / skill class a live tool row is rendered as. */
export type PhilLiveToolClass = 'read' | 'action' | 'skill';

/**
 * Explicit class overrides for tool names whose class is not obvious from the
 * verb prefix. The prefix heuristic in `deriveToolClass` covers the common
 * `list_` / `get_` reads and `create_` / `update_` actions; this map pins the
 * rest (skills, ledger writes, doc generation). An unmapped name with no
 * matching prefix defaults to `read` (the safe, lowest-claim class).
 */
const TOOL_CLASS_OVERRIDES: Record<string, PhilLiveToolClass> = {
  // Skills (governed playbooks / generators the loop invokes by name).
  run_skill: 'skill',
  invoke_skill: 'skill',
  grant_writing_playbook: 'skill',
  generate_loi: 'skill',
  draft_loi: 'skill',
  generate_document: 'skill',
  run_computer_sandbox: 'skill',
  generate_workspace_file: 'skill',
  generate_visual_asset: 'skill',
  record_workspace_walkthrough: 'skill',
  // Writes / governed actions that do not start with a create/update verb.
  stage_loi: 'action',
  apply_plan: 'action',
  start_orchestration: 'action',
  schedule_cloud_agent: 'action',
};

/** Verb prefixes that imply a write/action class. */
const ACTION_PREFIXES = ['create_', 'update_', 'delete_', 'stage_', 'apply_', 'set_', 'add_'];

/** Verb prefixes that imply a read class. */
const READ_PREFIXES = ['list_', 'get_', 'search_', 'read_', 'fetch_', 'recall_', 'find_'];

/** The one ellipsis character a running step carries (never three dots). */
export const PHIL_STEP_ELLIPSIS = '…';

/** True when the tool name starts with a write verb (the "Preparing an action" family). */
function isActionVerbName(name: string): boolean {
  return ACTION_PREFIXES.some((prefix) => name.startsWith(prefix));
}

/**
 * The step's label, sentence case and without punctuation: the -ing phrase for
 * a mapped tool, "Preparing an action for your approval" for an unmapped write
 * verb, else "Checking your records". Never the raw tool name. Pure.
 */
export function friendlyToolLabel(toolName: string): string {
  const name = toolName.trim().toLowerCase();
  if (!name) return 'Working';
  const mapped = PHIL_STEP_TOOL_LABELS[name];
  if (mapped) return mapped;
  if (isActionVerbName(name)) return PHIL_STEP_ACTION_LABEL;
  return 'Checking your records';
}

/**
 * The failed-step line: "Couldn't" plus the base verb and the rest of the label
 * ("Couldn't rank your top donors"). An unmapped read says "Couldn't check your
 * records". Pure.
 */
export function failedToolLabel(toolName: string): string {
  const label = friendlyToolLabel(toolName);
  const space = label.indexOf(' ');
  const verb = space === -1 ? label : label.slice(0, space);
  const rest = space === -1 ? '' : label.slice(space);
  const base = PHIL_STEP_VERB_BASE[verb];
  if (base) return `Couldn't ${base}${rest}`;
  if (label === 'Working') return "Couldn't finish this step";
  return `Couldn't ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/** The fields the displayed text depends on, so the history rows need no full step. */
export interface PhilLiveToolStepTextInput {
  toolName: string;
  label: string;
  status: 'running' | 'done';
  ok?: boolean;
}

/**
 * The words a step row shows right now: the label plus an ellipsis while it
 * runs, the label alone once done, the "Couldn't ..." line when it failed. Pure.
 */
export function philLiveToolStepText(step: PhilLiveToolStepTextInput): string {
  if (step.status === 'running') return `${step.label}${PHIL_STEP_ELLIPSIS}`;
  if (step.ok === false) return failedToolLabel(step.toolName);
  return step.label;
}

/** True when a value is one of the three tool classes (for narrowing a payload field). */
export function isPhilLiveToolClass(value: unknown): value is PhilLiveToolClass {
  return value === 'read' || value === 'action' || value === 'skill';
}

/**
 * Derive the read / action / skill class for a tool name, defaulting to `read`.
 * Checks an explicit override first, then the action / read verb prefixes, then
 * falls back to `read` (the lowest-claim class, mirroring the label fallback).
 * Pure.
 */
export function deriveToolClass(toolName: string): PhilLiveToolClass {
  const name = toolName.trim().toLowerCase();
  if (!name) return 'read';
  const override = TOOL_CLASS_OVERRIDES[name];
  if (override) return override;
  if (name.endsWith('_skill') || name.startsWith('skill_')) return 'skill';
  if (isActionVerbName(name)) return 'action';
  if (READ_PREFIXES.some((prefix) => name.startsWith(prefix))) return 'read';
  return 'read';
}
