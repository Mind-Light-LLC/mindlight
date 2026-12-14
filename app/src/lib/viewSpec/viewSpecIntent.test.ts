import { describe, expect, it } from 'vitest';
import { inferPromptViewIntent } from './viewSpecIntent';

describe('inferPromptViewIntent', () => {
  it('repairs gnatt typos into a Gantt grant timeline and never emits model names', () => {
    const res = inferPromptViewIntent('Manage all of the grants in a gnatt chart', 'grants');
    expect([res.dataset, res.mark, res.targetTab, res.routedCrossTab, res.title]).toEqual([
      'grants_portfolio',
      'gantt',
      'grants',
      false,
      'Grant timeline',
    ]);
    expect(res.descriptor.summary?.toLowerCase()).not.toContain('gemma');
  });

  it('flags cross-tab routing when asking for donor trends from Grants', () => {
    const res = inferPromptViewIntent('Show monthly donor giving with names in a table', 'grants');
    expect([res.dataset, res.mark, res.targetTab, res.routedCrossTab, res.detailLevel]).toEqual([
      'donations_ledger',
      'table',
      'donors',
      true,
      'records',
    ]);
  });

  it('infers safety-net datasets for caseloads, income bands, proof-locked disbursements, and audit receipts', () => {
    expect(inferPromptViewIntent('Active household caseload by status', 'programs').dataset).toBe(
      'cases_caseload',
    );
    expect(
      inferPromptViewIntent('Income band eligibility verifications good-through', 'verification')
        .dataset,
    ).toBe('eligibility_verifications');
    expect(
      inferPromptViewIntent('Proof-locked disbursements awaiting dual-control', 'financials')
        .dataset,
    ).toBe('proof_locked_disbursements');
    expect(
      inferPromptViewIntent('Tamper-evident audit trail receipts', 'verification').dataset,
    ).toBe('audit_trail_receipts');
  });
});
