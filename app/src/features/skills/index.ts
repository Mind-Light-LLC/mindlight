/**
 * @module features/skills
 *
 * Skills: the slash-skill command palette, the workspace command surface. A
 * global `/` + cmd+k palette that lists the workspace skills (capabilities)
 * derived from the world-model registry catalog, grouped by domain, and routes
 * each invocation to the right surface (view, Phil, or a governed work item).
 *
 * Import ONLY via this barrel (`@/features/skills`). No deep imports into the
 * feature internals.
 */
export { default as SkillPalette, type SkillPaletteProps } from './SkillPalette';
export { useSkillCatalog, type UseSkillCatalogResult } from './hooks/useSkillCatalog';
export { invokeSkill, type InvokeSkillOptions } from './runtime/skillInvocation';
export type {
  SkillEntry,
  SkillGroup,
  SkillRisk,
  SkillInput,
  SkillAudience,
  SkillInvocationContext,
  SkillInvocationResult,
} from './types';
