/**
 * The workspace a skill belongs to (Edge / Deno runtime).
 *
 * ONE closed vocabulary, shared by every kind of skill there is: hand-written
 * skills declare it in their manifest frontmatter, built-in recipes carry it as
 * a field, and org-built skills store it on their `phil_org_skills` row. That is
 * the point of putting it here rather than in a lookup table beside the menu: a
 * skill created tomorrow, by us or by a nonprofit through `/skill-builder`,
 * carries its workspace BY CONSTRUCTION and cannot be created without one.
 *
 * The ids are the dashboard tab ids verbatim (`DASHBOARD_TAB_ACCENTS` in
 * `src/features/phil/shell/navigation.ts`), so the client resolves a skill's
 * accent colour through the same `accentForTab` every other surface uses and no
 * second colour map exists to drift. Deliberately NOT imported across runtimes
 * (see `.claude/rules/edge-functions.md`); the client mirror is generated, and
 * `skills:contracts:check` fails the merge if the two stop matching.
 *
 * Pure data. No I/O. No `any`. No em dashes.
 */

/**
 * Every workspace a skill may belong to, in the order the composer menu and the
 * Settings catalog list them. Grants first because it is the deepest surface and
 * the one people reach for; `phil` last because a skill filed there is about the
 * assistant itself rather than about the nonprofit's work.
 */
export const SKILL_WORKSPACE_ORDER = [
  'grants',
  'donors',
  'campaigns',
  'programs',
  'events',
  'financials',
  'team',
  'discovery-map',
  'phil',
] as const;

/** A workspace id. Closed set; matches the dashboard tab ids exactly. */
export type SkillWorkspace = (typeof SKILL_WORKSPACE_ORDER)[number];

/** Human label for a workspace group header. */
export const SKILL_WORKSPACE_LABELS: Readonly<Record<SkillWorkspace, string>> = {
  grants: 'Grants',
  donors: 'Donors',
  campaigns: 'Campaigns',
  programs: 'Programs',
  events: 'Events',
  financials: 'Finances',
  team: 'Team',
  'discovery-map': 'Discovery',
  phil: 'Phil',
};

/** Narrowing guard. The generator and the recipe validator both gate on this. */
export function isSkillWorkspace(value: unknown): value is SkillWorkspace {
  return typeof value === 'string' && (SKILL_WORKSPACE_ORDER as readonly string[]).includes(value);
}

/** Sort position for a workspace; unknown sorts last rather than throwing. */
export function skillWorkspaceRank(workspace: string): number {
  const index = (SKILL_WORKSPACE_ORDER as readonly string[]).indexOf(workspace);
  return index === -1 ? SKILL_WORKSPACE_ORDER.length : index;
}

/**
 * The composer token shape. Kebab-case only, because `leadingSlashToken` in
 * `recipe.io.ts` matches `[a-z0-9-]+` and stops at an underscore: a snake_case
 * token would silently fail to route, which is exactly the defect this program
 * fixed (the old menu advertised 141 snake_case ids that could never fire).
 */
export const SKILL_SLASH_PATTERN = /^[a-z][a-z0-9-]{1,39}$/;

/** True when `value` is a usable composer token. */
export function isSkillSlash(value: unknown): value is string {
  return typeof value === 'string' && SKILL_SLASH_PATTERN.test(value);
}

/**
 * The leading `/slug` token of a message, lowercased, or null.
 *
 * Lives here rather than in `recipe.io.ts` (which re-exports it for its existing
 * importers) because the registry now needs it too: recipes are no longer the
 * only thing a token can route to. Pure; never throws.
 *
 * Note what the character class does NOT include. An underscore ends the match
 * attempt and yields null, which is correct and load-bearing: snake_case ids are
 * skill NAMES, not composer tokens, and quietly half-matching one would route a
 * turn on a prefix.
 */
export function leadingSlashToken(text: string): string | null {
  const match = /^\s*\/([a-z0-9-]+)(?=\s|$)/i.exec(text);
  return match ? match[1].toLowerCase() : null;
}
