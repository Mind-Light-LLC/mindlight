/**
 * Phil headless run: the level ceiling and the time budget (pure).
 *
 * THE CEILING. A run may go no further than the LOWEST of three grants: the
 * workspace autonomy setting, the level the installer chose, and the template's
 * maximum. A shared template is capped at approve whatever it declares, so a
 * gallery template can never carry auto into an org that did not write it.
 * Every input can only subtract.
 *
 * The workspace ladder (ask | safe | full) is not the task ladder, so it is
 * mapped first: `ask` still lets the model PROPOSE (staging never executes, see
 * `autonomyAllowsProposalTools`), so it caps at approve; `safe` and `full` let
 * the model commit some writes, so they cap at auto and the write gate decides
 * per action.
 *
 * THE TIME BUDGET is a ration (model-dependence.md): sized to what one aware
 * turn costs today. Its registry entry, `headless-run-time-budget` in
 * `scripts/audit/shim_registry.json` (proof: null, checked_against: null), is
 * OWED, not written: on 2026-10-08 the unlanded `feat/phil-model-bump` cell
 * held the claim on that file, so the entry ships in a follow-up cell.
 *
 * No I/O. No `any`. No em dashes.
 */

import type { PhilAutonomyLevel } from '../../philAutonomyPolicy.ts';
import type { HeadlessLevel, HeadlessTemplate } from './headlessTypes.ts';

const LEVEL_RANK: Record<HeadlessLevel, number> = { suggest: 0, approve: 1, auto: 2 };
const LEVELS: readonly HeadlessLevel[] = ['suggest', 'approve', 'auto'];

/** The most a shared template may ever grant. */
export const SHARED_TEMPLATE_MAX_LEVEL: HeadlessLevel = 'approve';

/** Coerce an untrusted level. Anything unrecognized is the most restrictive. */
export function parseHeadlessLevel(raw: unknown): HeadlessLevel {
  if (typeof raw !== 'string') return 'suggest';
  const value = raw.trim().toLowerCase();
  return (LEVELS as readonly string[]).includes(value) ? (value as HeadlessLevel) : 'suggest';
}

/** The workspace autonomy level expressed on the task ladder. */
export function autonomyCeiling(autonomy: PhilAutonomyLevel): HeadlessLevel {
  return autonomy === 'safe' || autonomy === 'full' ? 'auto' : 'approve';
}

function lowest(levels: readonly HeadlessLevel[]): HeadlessLevel {
  return levels.reduce((low, next) => (LEVEL_RANK[next] < LEVEL_RANK[low] ? next : low));
}

/** min(workspace autonomy, install level, template max, shared cap). */
export function effectiveHeadlessLevel(input: {
  autonomy: PhilAutonomyLevel;
  installLevel: HeadlessLevel;
  template: HeadlessTemplate;
}): HeadlessLevel {
  const templateMax = parseHeadlessLevel(input.template.maxLevel);
  const templateCeiling = input.template.shared
    ? lowest([templateMax, SHARED_TEMPLATE_MAX_LEVEL])
    : templateMax;
  return lowest([
    autonomyCeiling(input.autonomy),
    parseHeadlessLevel(input.installLevel),
    templateCeiling,
  ]);
}

/**
 * The autonomy the write gate sees for the model. Below auto the model may not
 * commit anything, which is what `ask` means to the gate; at auto the gate gets
 * the workspace's own level, so it can never see more than the org granted.
 */
export function gateAutonomyFor(
  level: HeadlessLevel,
  workspace: PhilAutonomyLevel,
): PhilAutonomyLevel {
  return level === 'auto' ? workspace : 'ask';
}

/** Ration: the budget a run gets when the caller asks for none or nonsense. */
export const HEADLESS_DEFAULT_TIME_BUDGET_MS = 45_000;
/** Ration: the most any one run may hold a worker. */
export const HEADLESS_MAX_TIME_BUDGET_MS = 120_000;
/** Ration: below this a turn cannot finish one model round, so it is raised to it. */
export const HEADLESS_MIN_TIME_BUDGET_MS = 5_000;

/** Clamp a requested budget into the ration. */
export function clampTimeBudgetMs(requested: number): number {
  if (!Number.isFinite(requested) || requested <= 0) return HEADLESS_DEFAULT_TIME_BUDGET_MS;
  return Math.min(
    HEADLESS_MAX_TIME_BUDGET_MS,
    Math.max(HEADLESS_MIN_TIME_BUDGET_MS, Math.floor(requested)),
  );
}
