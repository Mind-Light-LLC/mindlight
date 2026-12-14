/**
 * Phil skill-class routing (Edge / Deno runtime).
 *
 * A skill CLASS says what kind of work a skill does; a TIER says which model-cost
 * band serves it. This module is the ONE place a class becomes a tier, so the
 * routing decision is a table you can read, not twenty-eight manifests you have
 * to diff. The class is declared beside the skill registration
 * (`skills/registry.classes.ts`), never inside a skill's prompt code.
 *
 *   classify  ->  light      deterministic reads, staging, categorisation
 *   draft     ->  balanced   cited prose the human will edit before it ships
 *   reason    ->  balanced   open-ended judgement; `strong` ONLY when the caller
 *                            asks for escalation (the hook is `escalate: true`)
 *   unknown   ->  balanced   a skill nobody classified runs where everything
 *                            runs today. Fail-safe by construction.
 *
 * MODEL FACT, NOT A NONPROFIT FACT. Which band a class deserves is a bet about
 * the models in `routing.ts` at the time of writing, so this table is declared
 * in `scripts/audit/shim_registry.json` as a `ration` (re-tune, never delete).
 * A cheaper strong tier or a smarter light tier moves the column; a new kind of
 * nonprofit work adds a row. See .claude/rules/model-dependence.md.
 *
 * The escalation hook is deliberately the smallest thing that can carry the
 * decision: a boolean the caller already knows how to compute (the aware loop's
 * `tierPolicy.ts` has been deciding "is this turn hard" since 2026-07-09). It
 * is NOT a heuristic of its own, so nothing here re-reads the user's message.
 *
 * Every env override keeps working because the only way out of this module is
 * a `SkillTier`, and `modelForTier` (routing.ts) still reads
 * `PHIL_MODEL_LIGHT / _BALANCED / _STRONG` first. Pure. No I/O. No `any`.
 */

import type { SkillTier } from '../skills/types.ts';
import { type EnvGetter, modelForTier } from './routing.ts';

/** The closed set of skill classes. Add a row here AND to `CLASS_TIER_TABLE`. */
export const SKILL_CLASSES = ['classify', 'draft', 'reason'] as const;
export type SkillClass = (typeof SKILL_CLASSES)[number];

/**
 * The class-to-tier table. Flat literals on purpose so the shim audit and a
 * reviewer can read the whole routing policy in five lines.
 */
export const CLASS_TIER_TABLE: Readonly<Record<SkillClass, SkillTier>> = {
  classify: 'light',
  draft: 'balanced',
  reason: 'balanced',
};

/** The tier an unclassified skill runs on: the band everything runs on today. */
export const UNKNOWN_CLASS_TIER: SkillTier = 'balanced';

/** The tier `reason` escalates to when the caller asks. */
export const REASON_ESCALATION_TIER: SkillTier = 'strong';

/** Options for `skillClassToTier`. Kept to the one knob the spec allows. */
export interface SkillClassRoutingOptions {
  /**
   * Ask for the strong tier. Honoured ONLY for `reason`; a classify or draft
   * skill cannot escalate through this hook, because a routing bump for a
   * categorisation or a letter is a cost decision that belongs in the table,
   * not in a per-call flag.
   */
  escalate?: boolean;
}

/** True when `value` names a known class. Narrows unknown input at a seam. */
export function isSkillClass(value: unknown): value is SkillClass {
  return typeof value === 'string' && (SKILL_CLASSES as readonly string[]).includes(value);
}

/**
 * Resolve a skill class to a tier. Pure.
 *
 * `cls` is typed loosely on purpose: a class read off a manifest, a config
 * value, or a future field arrives as `unknown`, and the fail-safe answer for
 * anything unrecognised (a typo, undefined, a class added upstream before this
 * table learned it) is `balanced`, never a throw and never `light`.
 */
export function skillClassToTier(cls: unknown, opts: SkillClassRoutingOptions = {}): SkillTier {
  if (!isSkillClass(cls)) return UNKNOWN_CLASS_TIER;
  if (cls === 'reason' && opts.escalate === true) return REASON_ESCALATION_TIER;
  return CLASS_TIER_TABLE[cls];
}

/**
 * Resolve a class straight to a model id for the active provider. Goes through
 * `modelForTier`, so `PHIL_MODEL_*` and `PHIL_PROVIDER` win exactly as
 * they do for a tier resolved any other way.
 */
export function modelForSkillClass(
  cls: unknown,
  env: EnvGetter = Deno.env.get,
  opts: SkillClassRoutingOptions = {},
): string {
  return modelForTier(skillClassToTier(cls, opts), env);
}
