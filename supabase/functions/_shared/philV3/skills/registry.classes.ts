/**
 * Phil skill classes, declared beside the registration (Edge / Deno runtime).
 *
 * WHY A SEPARATE TABLE. The manifests (`manifests/*.md`) declare a TIER per
 * skill and have since Phil skills shipped, but a tier is an answer with the question
 * thrown away: `grant_draft: strong` does not say whether it is strong because
 * drafting needs it or because Opus was the only model that wrote well in June.
 * The class keeps the question. `providers/skillClass.ts` turns it into a tier
 * in one table, so a model bump re-tunes a column instead of touching twenty
 * eight files.
 *
 * WHAT THIS CHANGES AND WHAT IT DOES NOT. `withClassRoutedTier` rewrites the
 * `contract.tier` the spine hands to `providerFactory` (core.ts step 4), which
 * decides the provider's default model and its strong-to-balanced fallback. It
 * does NOT rewrite the model id a skill puts on the wire: today thirteen skill
 * modules compute `req.model` themselves from their STATIC contract constant
 * (`modelForTier(GRANT_DRAFT_CONTRACT.tier)`), and `anthropic.ts` always sends
 * `req.model`. Moving those call sites onto the class is a follow-up cell
 * (LEVER-2b); until it lands, a classified skill's provider and its request may
 * name different tiers, which is harmless (the request wins) and visible here.
 *
 * FAIL-SAFE. A registered skill with NO row below keeps the tier its manifest
 * declares. The pure function `skillClassToTier(undefined)` answers `balanced`
 * for the same case; the decorator is more conservative because a manifest tier
 * is a decision somebody already made, and this table exists to make routing
 * explicit, not to silently move an unclassified light read onto Sonnet.
 *
 * No I/O. No `any`. No cross-runtime import.
 */

import type { Skill, SkillTier } from './types.ts';
import { type SkillClass, skillClassToTier } from '../providers/skillClass.ts';

/**
 * Class per registered skill name. Dynamic families (recipes, artifact compose)
 * are matched by prefix in `skillClassFor`, because their names are built at
 * boot from catalogs this table cannot enumerate.
 */
export const SKILL_CLASS_BY_NAME: Readonly<Record<string, SkillClass>> = {
  // classify: deterministic reads, staging, and categorisation. None of these
  // call a model in `run()` today (verified 2026-09-11 against their ports), so
  // `light` here is the honest band, not a downgrade.
  expense_categorize: 'classify',
  transaction_match: 'classify',
  finance_coding_queue: 'classify',
  payroll_split: 'classify',
  finance_health: 'classify',
  grant_spend: 'classify',
  functional_expense: 'classify',
  program_health: 'classify',
  case_desk: 'classify',
  program_intake: 'classify',
  surface_edit: 'classify',
  grant_submit: 'classify',
  grant_outcome: 'classify',
  mission_edit: 'classify',
  donor_brief: 'classify',
  stewardship_draft: 'classify',
  grant_search: 'classify',
  // draft: cited prose or a structured artefact the human edits before it ships.
  // The manifests say `strong` for five of these; the class says `balanced`.
  // That is the routing change this table stages, and it reaches the wire only
  // when the follow-up cell moves the skills' own `modelForTier` calls here.
  grant_draft: 'draft',
  loi_draft: 'draft',
  appeal_draft: 'draft',
  campaign_draft: 'draft',
  mission_seed: 'draft',
  build_card: 'draft',
  build_surface: 'draft',
  skill_builder: 'draft',
  // reason: open-ended judgement over live rows or the open web. `balanced` by
  // default; `assist` keeps its own escalation (agent/tierPolicy.ts, flag
  // PHIL_ASSIST_TIER, default 'auto') and that policy is the caller that
  // would pass `escalate: true` once it routes through the class.
  assist: 'reason',
  strategize: 'reason',
  grant_review: 'reason',
  grant_live_scan: 'reason',
};

/** Name prefixes for skill families whose names are built at boot. */
const ORG_RECIPE_PREFIX = 'org_';
const ARTIFACT_COMPOSE_PREFIX = 'artifact_';

/**
 * Built-in recipe registry names (`recipeCatalog.ts` slugs with `-` as `_`).
 * Listed by name rather than by "anything else" so an unknown skill stays
 * unknown instead of being guessed into a class.
 */
const BUILT_IN_RECIPE_NAMES: ReadonlySet<string> = new Set([
  'thank_you_letter',
  'appeal_letter',
  'impact_story',
  'progress_report',
  'board_agenda',
]);

/**
 * The class for a registered skill name, or null when nobody classified it.
 * Recipes (built-in and `org_*`) draft documents; artifact compose skills only
 * STAGE a compose action the client executes, so they classify.
 */
export function skillClassFor(name: string): SkillClass | null {
  const declared = SKILL_CLASS_BY_NAME[name];
  if (declared) return declared;
  if (BUILT_IN_RECIPE_NAMES.has(name) || name.startsWith(ORG_RECIPE_PREFIX)) return 'draft';
  if (name.startsWith(ARTIFACT_COMPOSE_PREFIX)) return 'classify';
  return null;
}

/**
 * The class-routed tier for a skill name, or null when the skill has no class
 * (the caller then keeps whatever tier it already had).
 */
export function classRoutedTier(name: string): SkillTier | null {
  const cls = skillClassFor(name);
  return cls ? skillClassToTier(cls) : null;
}

/**
 * Decorate a skill so its `contract.tier` is the class-routed tier. Returns the
 * SAME object when the skill has no class, so identity checks and wrappers
 * applied earlier (`guardGrantDiscovery`) are undisturbed for unclassified
 * skills. Methods delegate by call, never by reference copy, so a skill
 * implemented as a class with private fields keeps working.
 */
export function withClassRoutedTier(skill: Skill): Skill {
  const tier = classRoutedTier(skill.contract.name);
  if (tier === null || tier === skill.contract.tier) return skill;
  return {
    contract: { ...skill.contract, tier },
    match: (message, session) => skill.match(message, session),
    run: (args) => skill.run(args),
    commit: (draft, session) => skill.commit(draft, session),
  };
}

/** Apply `withClassRoutedTier` across a registration list, preserving order. */
export function classRoutedSkills(skills: readonly Skill[]): Skill[] {
  return skills.map(withClassRoutedTier);
}
