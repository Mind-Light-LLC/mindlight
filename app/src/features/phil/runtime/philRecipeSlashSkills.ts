/**
 * The built-in recipe wave, as composer slash-catalog entries.
 *
 * A DELIBERATE client mirror of the Edge recipe catalog
 * (`supabase/functions/_shared/philV3/skills/recipeCatalog.ts`): slugs, titles,
 * descriptions, and now the workspace each one files under. There is NO
 * cross-runtime import per `.claude/rules/edge-functions.md`, so the ids are
 * kept in step by hand and pinned by `philRecipeSlashSkills.test.ts`, which
 * reads the Edge catalog as text and fails on drift.
 *
 * Recipes are data rather than manifests, which is why they are here instead of
 * in `philSkillCatalog.generated.ts` with the 25 hand-written skills. Org-built
 * skills are the third kind and load per workspace via `philOrgSkillsCatalog`.
 *
 * `skill-builder` is a hand-written skill and now lives in the generated
 * catalog, not here; listing it in both places would have double-entered it.
 */

import type { PhilSkillWorkspace } from './philSkillCatalog.generated';

export interface PhilRecipeSlashSkill {
  /** The `/slug` composer id (must equal the Edge recipe slug). */
  id: string;
  label: string;
  goal: string;
  /** The workspace this skill groups under (must equal the Edge recipe workspace). */
  workspace: PhilSkillWorkspace;
  /** The org-data classes the skill may cite (display mirror of the contract). */
  sources: readonly string[];
  /** True when the skill declines without cited org data (report-shaped). */
  requiresGrounding: boolean;
}

export const PHIL_RECIPE_SLASH_SKILLS: readonly PhilRecipeSlashSkill[] = [
  {
    id: 'thank-you-letter',
    label: 'Thank-you letter',
    goal: 'Write a warm donor thank-you letter, citing impact only from your data',
    workspace: 'donors',
    sources: ['mission', 'programs', 'outcomes'],
    requiresGrounding: false,
  },
  {
    id: 'appeal-letter',
    label: 'Fundraising appeal letter',
    goal: 'Draft a direct fundraising appeal letter grounded in your cited work',
    workspace: 'donors',
    sources: ['mission', 'programs', 'outcomes', 'knowledge'],
    requiresGrounding: false,
  },
  {
    id: 'impact-story',
    label: 'Impact story',
    goal: 'Turn your cited outcomes into a short supporter-facing impact story',
    workspace: 'donors',
    sources: ['mission', 'programs', 'outcomes', 'knowledge'],
    requiresGrounding: true,
  },
  {
    id: 'progress-report',
    label: 'Grant progress report',
    goal: 'Draft a funder progress report from your cited programs and outcomes',
    workspace: 'grants',
    sources: ['mission', 'programs', 'outcomes'],
    requiresGrounding: true,
  },
  {
    id: 'board-agenda',
    label: 'Board meeting agenda',
    goal: 'Prepare a board meeting agenda, folding in cited org updates where they exist',
    workspace: 'team',
    sources: ['mission', 'programs', 'outcomes'],
    requiresGrounding: false,
  },
];
