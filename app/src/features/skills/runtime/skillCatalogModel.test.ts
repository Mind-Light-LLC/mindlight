import { describe, expect, it } from 'vitest';
import type { PhilManifestCapability } from '@features/phil';
import type { SkillAudience } from '../types';
import {
  buildPaletteModel,
  domainLabel,
  groupSkillsByDomain,
  riskForCapability,
  selectWorkspaceSkills,
  skillMatchesQuery,
  toSkillEntry,
} from './skillCatalogModel';

const cap = (over: Partial<PhilManifestCapability>): PhilManifestCapability => ({
  name: 'list_open_grants',
  label: 'List Open Grants',
  description: 'Show the open grants.',
  details: 'Show the open grants. Returns id, name, funder.',
  domain: 'grants',
  access: 'read',
  scope: 'workspace',
  minimumPlan: null,
  actionName: null,
  inputs: [],
  ...over,
});

const allTiers: SkillAudience = { planTier: 'free', meetsTierRequirement: () => true };
const freeOnly: SkillAudience = {
  planTier: 'free',
  meetsTierRequirement: (required) => required === 'free',
};

describe('riskForCapability', () => {
  it('reads are read_only', () => {
    expect(riskForCapability(cap({ access: 'read' }))).toBe('read_only');
  });

  it('writes with an action commit on approve', () => {
    expect(riskForCapability(cap({ access: 'write', actionName: 'event-create' }))).toBe(
      'commits_on_approve',
    );
  });

  it('writes without an action are draft (routed to Phil)', () => {
    expect(riskForCapability(cap({ access: 'write', actionName: null }))).toBe('draft');
  });
});

describe('toSkillEntry', () => {
  it('maps the full details and the input data points through', () => {
    const entry = toSkillEntry(
      cap({
        details: 'Use when X. Returns Y. Do NOT use for Z.',
        inputs: [
          { name: 'limit', type: 'integer', description: 'Max rows.', required: false },
          { name: 'query', type: 'string', description: 'Search term.', required: true },
        ],
      }),
    );
    expect(entry.details).toBe('Use when X. Returns Y. Do NOT use for Z.');
    expect(entry.inputs).toHaveLength(2);
    expect(entry.inputs[1]).toEqual({
      name: 'query',
      type: 'string',
      description: 'Search term.',
      required: true,
    });
  });

  it('keeps an empty inputs array when the capability declares none', () => {
    expect(toSkillEntry(cap({ inputs: [] })).inputs).toEqual([]);
  });
});

describe('selectWorkspaceSkills', () => {
  it('keeps only workspace scope (drops public + staff)', () => {
    const catalog = [
      cap({ name: 'a', scope: 'workspace' }),
      cap({ name: 'b', scope: 'public' }),
      cap({ name: 'c', scope: 'staff' }),
    ];
    const result = selectWorkspaceSkills(catalog, allTiers);
    expect(result.map((s) => s.name)).toEqual(['a']);
  });

  it('drops skills whose minimumPlan the tier does not meet', () => {
    const catalog = [
      cap({ name: 'free_skill', minimumPlan: null }),
      cap({ name: 'pro_skill', minimumPlan: 'pro' }),
    ];
    expect(selectWorkspaceSkills(catalog, freeOnly).map((s) => s.name)).toEqual(['free_skill']);
    expect(selectWorkspaceSkills(catalog, allTiers).map((s) => s.name)).toEqual([
      'free_skill',
      'pro_skill',
    ]);
  });
});

describe('skillMatchesQuery', () => {
  const skill = toSkillEntry(cap({ label: 'List Open Grants', description: 'Show grants' }));

  it('matches an empty query', () => {
    expect(skillMatchesQuery(skill, '   ')).toBe(true);
  });

  it('matches a case-insensitive substring across all tokens', () => {
    expect(skillMatchesQuery(skill, 'open grant')).toBe(true);
    expect(skillMatchesQuery(skill, 'GRANTS')).toBe(true);
  });

  it('does not match an absent token', () => {
    expect(skillMatchesQuery(skill, 'donor')).toBe(false);
  });
});

describe('groupSkillsByDomain', () => {
  it('groups, labels, and orders domains canonically with alpha-sorted skills', () => {
    const skills = [
      toSkillEntry(cap({ name: 'd2', label: 'Donations', domain: 'donors' })),
      toSkillEntry(cap({ name: 'p1', label: 'Programs B', domain: 'programs' })),
      toSkillEntry(cap({ name: 'p0', label: 'Programs A', domain: 'programs' })),
    ];
    const groups = groupSkillsByDomain(skills);
    expect(groups.map((g) => g.domain)).toEqual(['programs', 'donors']);
    expect(groups[0].label).toBe('Programs');
    expect(groups[1].label).toBe('Development');
    expect(groups[0].skills.map((s) => s.label)).toEqual(['Programs A', 'Programs B']);
  });

  it('sorts unknown domains last', () => {
    const skills = [
      toSkillEntry(cap({ name: 'x', domain: 'zzz_custom' })),
      toSkillEntry(cap({ name: 'g', domain: 'grants' })),
    ];
    const groups = groupSkillsByDomain(skills);
    expect(groups[0].domain).toBe('grants');
    expect(groups[1].domain).toBe('zzz_custom');
  });
});

describe('domainLabel', () => {
  it('uses known labels and title-cases unknowns', () => {
    expect(domainLabel('finance')).toBe('Finances');
    expect(domainLabel('donors')).toBe('Development');
    expect(domainLabel('mystery')).toBe('Mystery');
  });
});

describe('buildPaletteModel', () => {
  it('returns grouped + flattened workspace skills filtered by query', () => {
    const catalog = [
      cap({ name: 'g', label: 'Grants Pipeline', domain: 'grants', scope: 'workspace' }),
      cap({ name: 'f', label: 'Burn Summary', domain: 'finance', scope: 'workspace' }),
      cap({ name: 'pub', label: 'Public', scope: 'public' }),
    ];
    const { groups, flat } = buildPaletteModel(catalog, allTiers, 'burn');
    expect(flat.map((s) => s.name)).toEqual(['f']);
    expect(groups).toHaveLength(1);
    expect(groups[0].domain).toBe('finance');
  });

  it('flat order matches grouped display order', () => {
    const catalog = [
      cap({ name: 'd', label: 'Donors', domain: 'donors', scope: 'workspace' }),
      cap({ name: 'p', label: 'Programs', domain: 'programs', scope: 'workspace' }),
    ];
    const { groups, flat } = buildPaletteModel(catalog, allTiers, '');
    const expected = groups.flatMap((group) => group.skills.map((s) => s.name));
    expect(flat.map((s) => s.name)).toEqual(expected);
    // programs is ordered before donors
    expect(flat[0].name).toBe('p');
  });
});
