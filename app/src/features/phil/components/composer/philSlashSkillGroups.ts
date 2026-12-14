/**
 * @module features/phil/components/composer/philSlashSkillGroups
 *
 * Pure grouping + ordering for the composer's skills catalog. UI-free and
 * React-free, so the ordering rules are unit-tested directly rather than
 * through a rendered menu.
 *
 * The menu groups by WORKSPACE because that is the only grouping the user
 * already has a mental model for: it is the same set of tabs they navigate, and
 * resolving each group's colour through `accentForTab` means the group header
 * for Grants is the same purple as the Grants tab, with no second colour map to
 * drift out of step.
 *
 * Every entry carries its own `workspace` from its own source of truth (a
 * manifest for a hand-written skill, the recipe literal for a built-in, the
 * stored recipe for an org-built one), so nothing here has to know what any
 * particular skill is. A skill added tomorrow groups correctly on arrival.
 */

import {
  PHIL_SKILL_WORKSPACE_LABELS,
  PHIL_SKILL_WORKSPACE_ORDER,
  type PhilSkillWorkspace,
} from '../../runtime/philSkillCatalog.generated';

/** One catalog row the composer can insert. */
export interface PhilSlashSkill {
  id: string;
  label: string;
  goal: string;
  workspace: PhilSkillWorkspace;
}

/** One workspace's rows, with the header the menu renders above them. */
export interface PhilSlashSkillGroup {
  workspace: PhilSkillWorkspace;
  label: string;
  skills: PhilSlashSkill[];
}

/** Sort position for a workspace. Unknown sorts last rather than throwing. */
function rank(workspace: string): number {
  const index = (PHIL_SKILL_WORKSPACE_ORDER as readonly string[]).indexOf(workspace);
  return index === -1 ? PHIL_SKILL_WORKSPACE_ORDER.length : index;
}

/**
 * Group in workspace order, preserving each source's own order within a group.
 *
 * Empty workspaces are omitted rather than rendered as empty headers, which
 * matters while filtering: typing `/donor` should show a Donors group and
 * nothing else, not nine headers with one row under one of them.
 */
export function groupSlashSkills(skills: readonly PhilSlashSkill[]): PhilSlashSkillGroup[] {
  const byWorkspace = new Map<PhilSkillWorkspace, PhilSlashSkill[]>();
  for (const skill of skills) {
    const bucket = byWorkspace.get(skill.workspace);
    if (bucket) bucket.push(skill);
    else byWorkspace.set(skill.workspace, [skill]);
  }
  return [...byWorkspace.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([workspace, grouped]) => ({
      workspace,
      label: PHIL_SKILL_WORKSPACE_LABELS[workspace] ?? workspace,
      skills: grouped,
    }));
}

/**
 * The flat, workspace-ordered list keyboard navigation walks.
 *
 * Arrow keys move through this, and the rendered groups are built from the same
 * array, so the highlighted row and the selected index can never disagree. That
 * is the whole reason this returns a flat list rather than the menu flattening
 * the groups again for itself.
 */
export function flattenGroups(groups: readonly PhilSlashSkillGroup[]): PhilSlashSkill[] {
  return groups.flatMap((group) => group.skills);
}
