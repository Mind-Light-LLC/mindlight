import { describe, expect, it } from 'vitest';
import {
  applicationToGrantRecord,
  buildGrantPipeline,
  classifyStatus,
  toGrantRecord,
  type GrantRecord,
} from './grantPipelineModel';

const grant = (over: Partial<GrantRecord> & { id: string; title: string }): GrantRecord => ({
  funder: 'A Foundation',
  status: 'drafting',
  deadline: null,
  amountRequested: 10_000,
  programId: null,
  updatedAt: '2026-09-01T12:00:00Z',
  ...over,
});
const grants: GrantRecord[] = [
  grant({ id: 'g-late', title: 'Late one', status: 'submitted', deadline: '2026-09-01' }),
  grant({
    id: 'g-soon',
    title: 'Soon one',
    status: 'drafting',
    deadline: '2026-10-02',
    programId: 'p1',
  }),
  grant({
    id: 'g-far',
    title: 'Far one',
    status: 'researching',
    deadline: '2026-12-15',
    amountRequested: null,
  }),
  grant({ id: 'g-none', title: 'Undated one', status: 'pending' }),
  grant({
    id: 'g-won',
    title: 'Won one',
    status: 'awarded',
    deadline: '2026-03-01',
    amountRequested: 50_000,
  }),
  grant({
    id: 'g-old-won',
    title: 'Old win',
    status: 'awarded',
    deadline: '2025-03-01',
    updatedAt: '2025-04-01T00:00:00Z',
  }),
  grant({ id: 'g-rep', title: 'Reporting one', status: 'reporting', deadline: '2026-01-10' }),
  grant({
    id: 'g-lost',
    title: 'Lost one',
    status: 'declined',
    deadline: '2026-05-01',
    amountRequested: 5_000,
  }),
  grant({ id: 'g-blank', title: 'Blank status', status: null, deadline: '2026-11-01' }),
];

describe('classifyStatus', () => {
  it('reads the product vocabulary: awarded and reporting are won, declined and its kin are lost, the rest are open', () => {
    expect(classifyStatus('awarded')).toEqual({ label: 'Awarded', group: 'awarded' });
    expect(classifyStatus('reporting')).toEqual({ label: 'Reporting', group: 'awarded' });
    expect(classifyStatus('declined')).toEqual({ label: 'Declined', group: 'closed' });
    expect(classifyStatus('rejected')).toEqual({ label: 'Declined', group: 'closed' });
    expect(classifyStatus('failed')).toEqual({ label: 'Declined', group: 'closed' });
    expect(classifyStatus('submitted')).toEqual({ label: 'Submitted', group: 'open' });
    expect(classifyStatus('pending')).toEqual({ label: 'In review', group: 'open' });
    expect(classifyStatus(' Drafting ')).toEqual({ label: 'Drafting', group: 'open' });
    expect(classifyStatus('extracted')).toEqual({ label: 'Drafting', group: 'open' });
    expect(classifyStatus(null)).toEqual({ label: 'No status', group: 'open' });
  });
});

describe('toGrantRecord', () => {
  it('maps a nonprofit_grants row, falling back to grant_name and reading a timestamp deadline as a day', () => {
    expect(
      toGrantRecord({
        id: 'g1',
        title: null,
        grant_name: 'Youth arts',
        funder_name: 'City',
        status: 'submitted',
        deadline: '2026-10-02T00:00:00+00:00',
        amount_requested: '2500',
        program_id: 'p1',
        updated_at: '2026-09-01T12:00:00Z',
      }),
    ).toEqual({
      id: 'g1',
      title: 'Youth arts',
      funder: 'City',
      status: 'submitted',
      deadline: '2026-10-02',
      amountRequested: 2500,
      programId: 'p1',
      updatedAt: '2026-09-01T12:00:00Z',
    });
    expect(toGrantRecord({ id: 'g2', funder_name: '', amount_requested: 0 })).toMatchObject({
      title: 'Untitled grant',
      funder: 'Funder not recorded',
      amountRequested: null,
      status: null,
    });
  });
});

describe('buildGrantPipeline', () => {
  const report = buildGrantPipeline({ grants, programNames: { p1: 'Meals' }, asOf: '2026-09-22' });

  it('sorts by deadline ascending with the undated grant last and counts days from the as-of day', () => {
    expect(report.rows.map((r) => r.id)).toEqual([
      'g-old-won',
      'g-rep',
      'g-won',
      'g-lost',
      'g-late',
      'g-soon',
      'g-blank',
      'g-far',
      'g-none',
    ]);
    const soon = report.rows.find((r) => r.id === 'g-soon')!;
    expect(soon).toMatchObject({ program: 'Meals', daysToDeadline: 10, status: 'Drafting' });
    expect(report.rows.find((r) => r.id === 'g-late')?.daysToDeadline).toBe(-21);
    expect(report.rows.at(-1)).toMatchObject({
      id: 'g-none',
      daysToDeadline: null,
      program: 'No program',
    });
  });

  it('totals by status group and names the open pipeline, the next deadline and this year', () => {
    expect(report.groups).toEqual({
      open: { grants: 5, requested: 40_000 },
      awarded: { grants: 3, requested: 70_000 },
      closed: { grants: 1, requested: 5_000 },
    });
    expect(report.byStatus.map((r) => [r.label, r.grants])).toEqual([
      ['Drafting', 1],
      ['In review', 1],
      ['No status', 1],
      ['Researching', 1],
      ['Submitted', 1],
      ['Awarded', 2],
      ['Reporting', 1],
      ['Declined', 1],
    ]);
    expect(report.openCount).toBe(5);
    expect(report.openRequested).toBe(40_000);
    expect(report.nextDeadline).toBe('2026-10-02');
    expect(report.daysToNextDeadline).toBe(10);
    expect(report.awardedThisYear).toBe(2);
    expect(report.closedThisYear).toBe(1);
  });

  it('names the overdue, undated and unpriced grants as gaps', () => {
    expect(report.overdueOpen.map((r) => r.id)).toEqual(['g-late']);
    expect(report.undatedOpen.map((r) => r.id)).toEqual(['g-none']);
    expect(report.noAmount.map((r) => r.id)).toEqual(['g-far']);
    expect(report.issues).toEqual([
      '1 open grant has a deadline before 2026-09-22 and no decision recorded: Late one. Record the outcome or the new deadline.',
      '1 open grant carries no deadline and sorts last: Undated one.',
      '1 grant carries no requested amount; the totals exclude it: Far one.',
    ]);
  });

  it('says so when nothing is recorded and when no open deadline is ahead', () => {
    const empty = buildGrantPipeline({ grants: [], asOf: '2026-09-22' });
    expect(empty.rows).toEqual([]);
    expect(empty.nextDeadline).toBeNull();
    expect(empty.daysToNextDeadline).toBeNull();
    expect(empty.issues).toEqual(['No grants are recorded in the workspace.']);
    const behind = buildGrantPipeline({ grants: [grants[0]], asOf: '2026-09-22' });
    expect(behind.nextDeadline).toBeNull();
    expect(behind.overdueOpen).toHaveLength(1);
  });

  it('reads an application row, with or without a linked opportunity (FIN-4)', () => {
    // The prod shape: no opportunity, amount 0 meaning "not entered".
    const bare = applicationToGrantRecord({
      id: 'a1',
      status: 'saved',
      amount_requested: 0,
      amount_awarded: null,
      grant_opportunity_id: null,
      program_id: null,
      updated_at: '2026-08-05T00:00:00+00:00',
    });
    expect(bare).toEqual({
      id: 'a1',
      title: 'Untitled application',
      funder: 'Funder not recorded',
      status: 'saved',
      deadline: null,
      amountRequested: null,
      programId: null,
      updatedAt: '2026-08-05T00:00:00+00:00',
    });
    const linked = applicationToGrantRecord({
      id: 'a2',
      status: 'in_progress',
      amount_requested: 150000,
      grant_opportunity: {
        funder_name: 'Ford',
        title: 'Arts access',
        deadline: '2026-10-05T00:00:00Z',
      },
    });
    expect(linked).toMatchObject({
      title: 'Arts access',
      funder: 'Ford',
      deadline: '2026-10-05',
      amountRequested: 150000,
    });
    // saved and in_progress are open, as the Grants workspace counts them.
    expect(classifyStatus('saved').group).toBe('open');
    expect(classifyStatus('in_progress')).toEqual({ label: 'Drafting', group: 'open' });
  });
});
