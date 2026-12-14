import { describe, expect, it } from 'vitest';
import type { EnrichedApplicationRow } from '../../workspace-v2/portfolio/applicationDisplay';
import { composeCoverEmail, resolveApprovalsSigner, resolveFunderRel } from './approvalsCoverEmail';

function makeRow(overrides: Record<string, unknown> = {}): EnrichedApplicationRow {
  return {
    id: 'app-cover-1',
    status: 'in_review',
    amount_requested: 120_000,
    amount_awarded: 40_000,
    grant_opportunity: {
      title: 'Youth Arts & Opportunity Initiative',
      funder_name: 'California Community Foundation',
      deadline: '2027-02-01',
      grantor_contact: {
        name: 'Elena Vance',
        email: 'evance@calfund.org',
      },
    },
    creation_context: {
      program_name: 'South LA Youth Cohort',
    },
    ...overrides,
  } as unknown as EnrichedApplicationRow;
}

describe('approvalsCoverEmail', () => {
  it('resolves funder contact, email, program commitment, deadline, and amounts', () => {
    const rel = resolveFunderRel(makeRow());
    expect(rel).toEqual({
      contactName: 'Elena Vance',
      contactEmail: 'evance@calfund.org',
      programName: 'South LA Youth Cohort',
      deadline: '2027-02-01',
      reqUsd: '$120,000',
      awdUsd: '$40,000',
    });
  });

  it('resolves signer identity from profile, team roster, and selected reviewer role', () => {
    const signer = resolveApprovalsSigner(
      'executive',
      [],
      {
        nonprofit: { id: 'np-1', name: 'All Peoples Community Center' },
        team: [{ profile_id: 'u-1', full_name: 'Brandy Muniz', role: 'executive_director' }],
      } as never,
      { user: { id: 'u-1' }, profile: null },
    );
    expect(signer).toEqual({
      name: 'Brandy Muniz',
      roleTitle: 'Executive Director',
      orgName: 'All Peoples Community Center',
    });
  });

  it('composes a 1:1 relationship-grounded cover email with zero fill-in placeholders', () => {
    const signer = {
      name: 'Brandy Muniz',
      roleTitle: 'Executive Director',
      orgName: 'All Peoples Community Center',
    };
    const { draft } = composeCoverEmail(
      makeRow(),
      'Verified against FY27 board-approved budget.',
      signer,
    );
    expect(draft.donorName).toBe('Elena Vance');
    expect(draft.donorEmail).toBe('evance@calfund.org');
    expect(draft.subject).toBe(
      'Grant Application Submission: Youth Arts & Opportunity Initiative (All Peoples Community Center)',
    );
    expect(draft.fallbackBody).toContain('Dear Elena Vance,');
    expect(draft.fallbackBody).toContain('$120,000');
    expect(draft.fallbackBody).toContain('$40,000');
    expect(draft.fallbackBody).toContain('South LA Youth Cohort');
    expect(draft.fallbackBody).toContain('Brandy Muniz');
    expect(draft.fallbackBody).not.toMatch(/\[.*\]/);
  });
});
