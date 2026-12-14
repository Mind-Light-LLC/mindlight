import { describe, expect, it } from 'vitest';
import { flattenGroups, groupSlashSkills, type PhilSlashSkill } from './philSlashSkillGroups';
import { PHIL_SKILL_CATALOG } from '../../runtime/philSkillCatalog.generated';
import { PHIL_TEMPLATE_CATALOG } from '../../runtime/philTemplateCatalog.generated';
import { STATIC_SLASH_SKILLS } from './usePhilSlashSkills';

function skill(id: string, workspace: PhilSlashSkill['workspace']): PhilSlashSkill {
  return { id, label: id, goal: `goal for ${id}`, workspace };
}

describe('groupSlashSkills', () => {
  it('orders groups by workspace, not by the order skills arrived in', () => {
    const groups = groupSlashSkills([
      skill('finance-health', 'financials'),
      skill('grant-draft', 'grants'),
      skill('donor-brief', 'donors'),
    ]);
    expect(groups.map((g) => g.workspace)).toEqual(['grants', 'donors', 'financials']);
  });

  it('preserves the incoming order WITHIN a group', () => {
    const groups = groupSlashSkills([
      skill('grant-draft', 'grants'),
      skill('loi', 'grants'),
      skill('grant-review', 'grants'),
    ]);
    expect(groups[0].skills.map((s) => s.id)).toEqual(['grant-draft', 'loi', 'grant-review']);
  });

  it('omits workspaces with no matches rather than rendering empty headers', () => {
    const groups = groupSlashSkills([skill('donor-brief', 'donors')]);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('Donors');
  });

  it('returns no groups for no matches', () => {
    expect(groupSlashSkills([])).toEqual([]);
  });
});

describe('flattenGroups', () => {
  it('flattens in render order, which is what keyboard navigation walks', () => {
    // The bug this pins: if the flat list and the rendered rows disagree, the
    // highlighted row and the row Enter selects are different rows.
    const input = [
      skill('finance-health', 'financials'),
      skill('grant-draft', 'grants'),
      skill('donor-brief', 'donors'),
    ];
    expect(flattenGroups(groupSlashSkills(input)).map((s) => s.id)).toEqual([
      'grant-draft',
      'donor-brief',
      'finance-health',
    ]);
  });

  it('round-trips every input skill exactly once', () => {
    const input = [
      skill('a', 'grants'),
      skill('b', 'grants'),
      skill('c', 'phil'),
      skill('d', 'donors'),
    ];
    expect(flattenGroups(groupSlashSkills(input))).toHaveLength(input.length);
  });
});

describe('the generated registry catalog', () => {
  it('carries only kebab-case tokens, because a snake_case one cannot route', () => {
    // `leadingSlashToken` matches [a-z0-9-]+ and stops at an underscore, so a
    // snake_case entry would be advertised and then fall through to `assist`.
    // That was the defect across 141 of the old menu's 148 entries.
    for (const entry of PHIL_SKILL_CATALOG) {
      expect(entry.id, `token /${entry.id}`).toMatch(/^[a-z][a-z0-9-]*$/);
    }
  });

  it('gives every entry a workspace the grouper can place', () => {
    const placed = groupSlashSkills([...PHIL_SKILL_CATALOG]);
    expect(flattenGroups(placed)).toHaveLength(PHIL_SKILL_CATALOG.length);
  });

  it('has no duplicate tokens', () => {
    const ids = PHIL_SKILL_CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('artifact templates in the slash menu', () => {
  it('lists every artifact template', () => {
    // The listing half of "listed == routable". The Edge half is
    // artifactCompose.test.ts, "every artifact template is routable from chat".
    // Both are needed: a template can be routable and undiscoverable, or listed
    // and dead, and each failure looks normal from the other side.
    const listed = new Set(STATIC_SLASH_SKILLS.map((s) => s.id));
    for (const template of PHIL_TEMPLATE_CATALOG) {
      expect(listed, `template '${template.id}' is not in the menu`).toContain(template.id);
    }
  });

  it('groups each template under the workspace its manifest declares', () => {
    const byId = new Map(STATIC_SLASH_SKILLS.map((s) => [s.id, s]));
    for (const template of PHIL_TEMPLATE_CATALOG) {
      expect(byId.get(template.id)?.workspace).toBe(template.workspace);
    }
  });
});
