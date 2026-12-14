import { describe, expect, it } from 'vitest';

import { buildBokEntitySections } from './bokEntities';
import type { BokSectionsInput } from './bokSections';
import type { Aspiration, Mission, Pillar } from '@api';
import type { TeamMember } from '../types';

const now = new Date('2026-08-24T12:00:00.000Z');

function monthsAgo(months: number): string {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  d.setUTCDate(1);
  return d.toISOString();
}

const ada: TeamMember = {
  id: 't1',
  full_name: 'Ada Iyer',
  role: 'admin',
  job_title: 'Program Director',
  department: 'Programs',
  joined_at: monthsAgo(38),
  bio: 'Runs the canopy work and mentors the youth stewards.',
  profiles: { full_name: 'Ada Iyer', avatar_url: 'https://example.test/ada.jpg' },
};

const input: BokSectionsInput = {
  mission: {
    mission_statement: 'Bring verified light to nonprofit work.',
    vision_statement: 'Every org trusted by default.',
    problem_statement: 'Trust is expensive to prove.',
    geographic_scope: 'Southeast Michigan',
  } as Mission,
  pillars: [
    {
      name: 'Verified storytelling',
      description: 'Film work grounded in verified records.',
      deleted_at: null,
      archived_at: null,
    } as Pillar,
  ],
  aspirations: [
    {
      title: 'Serve 500 families',
      description: 'Grow the family program.',
      metric: 'families served',
      deleted_at: null,
      retired_at: null,
    } as Aspiration,
  ],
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
  team: [ada],
  approvedEntries: [
    {
      id: 'm1',
      status: 'approved',
      content: 'Ada Iyer prefers morning check-ins.',
      provided_or_inferred: 'provided',
    },
  ],
};

describe('buildBokEntitySections', () => {
  it('makes people clickable entities with position, not permission level', () => {
    const people = buildBokEntitySections(input, now).find((s) => s.id === 'people');
    const card = people?.entities.find((e) => e.title === 'Ada Iyer');
    expect(card?.kind).toBe('person');
    expect(card?.subtitle).toContain('Program Director');
    expect(card?.fields.some((f) => f.label === 'Position' && f.value === 'Program Director')).toBe(
      true,
    );
    expect(card?.fields.some((f) => f.value === 'admin')).toBe(false);
    expect(card?.imageUrl).toBe('https://example.test/ada.jpg');
    expect(card?.memoryIds).toEqual(['m1']);
  });

  it('does not invent a Team summary card', () => {
    const people = buildBokEntitySections(input, now).find((s) => s.id === 'people');
    expect(people?.entities.some((e) => e.title === 'Team')).toBe(false);
  });

  it('keeps funding free of donor identity', () => {
    const funding = buildBokEntitySections(input, now).find((s) => s.id === 'funding');
    const serialized = JSON.stringify(funding);
    expect(serialized).toContain('3 totaling $750');
    expect(serialized).toContain('State Arts Council');
    expect(serialized).not.toMatch(/@/);
    expect(serialized).not.toContain('Ada Iyer');
  });

  it('is deterministic for the same now', () => {
    expect(buildBokEntitySections(input, now)).toEqual(buildBokEntitySections(input, now));
  });
});
