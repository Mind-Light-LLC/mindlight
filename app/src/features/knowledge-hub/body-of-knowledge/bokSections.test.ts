import { describe, expect, it } from 'vitest';

import { buildBokSections, type BokSectionsInput } from './bokSections';
import type { Aspiration, Mission, Pillar } from '@api';

const mission = {
  mission_statement: 'Bring verified light to nonprofit work.',
  vision_statement: 'Every org trusted by default.',
  problem_statement: 'Trust is expensive to prove.',
  geographic_scope: 'Southeast Michigan',
} as Mission;

const pillar = {
  name: 'Verified storytelling',
  description: 'Film work grounded in verified records.',
  deleted_at: null,
  archived_at: null,
} as Pillar;

const aspiration = {
  title: 'Serve 500 families',
  description: 'Grow the family program.',
  metric: 'families served',
  deleted_at: null,
  retired_at: null,
} as Aspiration;

const fullInput: BokSectionsInput = {
  mission,
  pillars: [pillar],
  aspirations: [aspiration],
  programs: [
    {
      id: 'p1',
      nonprofitId: 'org-1',
      name: 'Tutoring',
      status: 'active',
      budget: 12000,
      focusArea: 'Education',
      startDate: null,
      beneficiariesServed: 40,
    },
  ],
  grants: [
    {
      id: 'g1',
      nonprofitId: 'org-1',
      title: null,
      grantName: null,
      funderName: 'State Arts Council',
      status: 'draft',
      amountRequested: 25000,
      deadline: null,
      focusArea: null,
    },
    {
      id: 'g2',
      nonprofitId: 'org-1',
      title: null,
      grantName: null,
      funderName: 'Local Fund',
      status: 'submitted',
      amountRequested: 10000,
      deadline: null,
      focusArea: null,
    },
  ],
  donations: {
    totalCount: 3,
    completedCount: 3,
    completedSum: 750,
    last90dCount: 1,
    last90dSum: 250,
    mixedCurrency: false,
    currencies: ['USD'],
    byProgram: [],
  },
  team: [{ profile_id: 'u1', full_name: 'Dishant Pujara', role: 'owner' }],
  approvedEntries: [
    {
      id: 'm1',
      status: 'approved',
      content: 'We rely on volunteer mentors.',
      provided_or_inferred: 'provided',
    },
    {
      id: 'm2',
      status: 'candidate',
      content: 'Unconfirmed note that must not appear.',
    },
  ],
};

describe('buildBokSections', () => {
  it('composes all sources into canonical facet order', () => {
    const sections = buildBokSections(fullInput);
    expect(sections.map((section) => section.id)).toEqual([
      'identity',
      'programs',
      'people',
      'funding',
      'community',
      'impact',
      'working',
      'other',
    ]);
    const identity = sections.find((section) => section.id === 'identity');
    expect(identity?.facts.some((fact) => fact.value.includes('verified light'))).toBe(true);
    expect(identity?.facts.some((fact) => fact.label === 'Pillar: Verified storytelling')).toBe(
      true,
    );
    const impact = sections.find((section) => section.id === 'impact');
    expect(impact?.facts.some((fact) => fact.label?.startsWith('Aspiration'))).toBe(true);
  });

  it('keeps the funding section aggregates-only', () => {
    const funding = buildBokSections(fullInput).find((section) => section.id === 'funding');
    expect(funding).toBeDefined();
    const serialized = JSON.stringify(funding);
    expect(serialized).toContain('3 gifts totaling $750');
    expect(serialized).toContain('2 applications on record');
    // No donor identity fields exist on BokFact by construction; assert no
    // name/email-shaped values leaked in from any source either.
    expect(serialized).not.toMatch(/@/);
    expect(serialized).not.toContain('Dishant');
  });

  it('carries provenance on memory facts and excludes non-approved entries', () => {
    const sections = buildBokSections(fullInput);
    const allFacts = sections.flatMap((section) => section.facts);
    const memoryFacts = allFacts.filter((fact) => fact.source === 'memory');
    expect(memoryFacts).toHaveLength(1);
    expect(memoryFacts[0]?.provenance).toBe('provided');
    expect(JSON.stringify(sections)).not.toContain('Unconfirmed note');
  });

  it('adds program chips for deep links', () => {
    const programs = buildBokSections(fullInput).find((section) => section.id === 'programs');
    expect(programs?.facts[0]?.chip).toEqual({ kind: 'program', id: 'p1', label: 'Tutoring' });
  });

  it('returns all sections with empty fact lists for an empty org', () => {
    const sections = buildBokSections({
      mission: null,
      pillars: [],
      aspirations: [],
      programs: [],
      grants: [],
      donations: null,
      team: [],
      approvedEntries: [],
    });
    expect(sections).toHaveLength(8);
    expect(sections.every((section) => section.facts.length === 0)).toBe(true);
  });

  it('is deterministic for the same input', () => {
    expect(buildBokSections(fullInput)).toEqual(buildBokSections(fullInput));
  });
});
