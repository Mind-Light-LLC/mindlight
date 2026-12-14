import { describe, expect, it } from 'vitest';
import { buildBokSections, type BokFact, type BokSectionsInput } from './bokSections';
import type { TeamMember } from '../types';

/**
 * The people section used to be "name: role" and nothing else, so Phil could say
 * Michael Flood was an admin and not one thing more. Every column it needed was
 * already in the payload. These pin that it uses them.
 *
 * Tenure is asserted with ranges rather than exact strings, because the
 * production call passes `new Date()` and a test that hard-codes "3 years" would
 * start failing on its own next August.
 */

function peopleFacts(team: TeamMember[]): BokFact[] {
  const input: BokSectionsInput = {
    mission: null,
    pillars: [],
    aspirations: [],
    programs: [],
    grants: [],
    donations: null,
    team,
    approvedEntries: [],
  };
  const people = buildBokSections(input).find((s) => s.id === 'people');
  return people?.facts ?? [];
}

/** A start date exactly `months` before now, so tenure copy is deterministic. */
function monthsAgo(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(1);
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

const sam: TeamMember = {
  id: 't2',
  full_name: 'Sam Ortiz',
  role: 'staff',
  job_title: 'Field Coordinator',
  joined_at: monthsAgo(2),
  reports_to_team_member_id: 't1',
};

const row = (facts: BokFact[], name: string) => facts.find((f) => f.label === name);

describe('the people section', () => {
  it('leads with the position, not the permission level', () => {
    const value = row(peopleFacts([ada]), 'Ada Iyer')?.value ?? '';
    expect(value).toContain('Program Director');
    // "admin" is what she can click, not what she does here.
    expect(value.startsWith('admin')).toBe(false);
  });

  it('states tenure in years, never a raw date', () => {
    const value = row(peopleFacts([ada]), 'Ada Iyer')?.value ?? '';
    expect(value).toMatch(/here 3 years/);
    expect(value).not.toContain(ada.joined_at as string);
  });

  it('names the department', () => {
    expect(row(peopleFacts([ada]), 'Ada Iyer')?.value).toContain('in Programs');
  });

  it('names who a person works with, in both directions', () => {
    const facts = peopleFacts([ada, sam]);
    expect(row(facts, 'Sam Ortiz')?.value).toContain('works with Ada Iyer');
    expect(row(facts, 'Ada Iyer')?.value).toContain('Sam Ortiz reports to them');
  });

  it('quotes the bio in the person’s own words', () => {
    expect(row(peopleFacts([ada]), 'Ada Iyer')?.value).toContain('mentors the youth stewards');
  });

  it('carries the avatar so a colleague has a face', () => {
    expect(row(peopleFacts([ada]), 'Ada Iyer')?.imageUrl).toBe('https://example.test/ada.jpg');
  });

  it('says new this month rather than 0 months', () => {
    const value = row(peopleFacts([{ ...sam, joined_at: monthsAgo(0) }]), 'Sam Ortiz')?.value ?? '';
    expect(value).toContain('new this month');
  });

  it('leaves out people who are no longer here', () => {
    const facts = peopleFacts([ada, { ...sam, status: 'inactive' }]);
    expect(row(facts, 'Sam Ortiz')).toBeUndefined();
    expect(row(facts, 'Team')?.value).toContain('1 person');
  });
});
