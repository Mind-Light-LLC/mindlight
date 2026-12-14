import { describe, expect, it, vi } from 'vitest';

// The module imports the api client at load time; the pure helpers under test never
// touch it, so a minimal mock keeps the unit isolated.
vi.mock('@api/client', () => ({ default: { invoke: vi.fn() } }));

import { buildPhilCommitInvokeArgs, readPhilCommitOutcome } from './philCommitActions';

describe('buildPhilCommitInvokeArgs', () => {
  it('builds the grant_submit body with the action discriminator', () => {
    expect(
      buildPhilCommitInvokeArgs('grant_submit', { nonprofitId: 'np1', applicationId: 'app1' }),
    ).toEqual({ action: 'grant_submit', nonprofitId: 'np1', applicationId: 'app1' });
  });

  it('builds grant_approve identically shaped to grant_submit', () => {
    expect(
      buildPhilCommitInvokeArgs('grant_approve', { nonprofitId: 'np1', applicationId: 'app1' }),
    ).toEqual({ action: 'grant_approve', nonprofitId: 'np1', applicationId: 'app1' });
  });

  it('forwards the human verdict + awarded amount for grant_outcome (money is a body field)', () => {
    expect(
      buildPhilCommitInvokeArgs('grant_outcome', {
        nonprofitId: 'np1',
        applicationId: 'app1',
        outcome: 'funded',
        awardedAmount: 5000,
        decisionNotes: 'Approved at full ask.',
      }),
    ).toEqual({
      action: 'grant_outcome',
      nonprofitId: 'np1',
      applicationId: 'app1',
      outcome: 'funded',
      awardedAmount: 5000,
      decisionNotes: 'Approved at full ask.',
    });
  });

  it('omits an unset awarded amount (a declined decision carries no money field)', () => {
    const args = buildPhilCommitInvokeArgs('grant_outcome', {
      nonprofitId: 'np1',
      applicationId: 'app1',
      outcome: 'declined',
      awardedAmount: null,
    });
    expect(args).toEqual({
      action: 'grant_outcome',
      nonprofitId: 'np1',
      applicationId: 'app1',
      outcome: 'declined',
    });
    expect(args).not.toHaveProperty('awardedAmount');
  });

  it('forwards the confirmed draft verbatim for mission_seed', () => {
    const draft = { kind: 'mission_seed', nonprofitId: 'np1', mission: { missionStatement: {} } };
    expect(buildPhilCommitInvokeArgs('mission_seed', { nonprofitId: 'np1', draft })).toEqual({
      action: 'mission_seed',
      nonprofitId: 'np1',
      draft,
    });
  });

  it('builds the single-field mission_edit body with citations and only-when-set entityId', () => {
    const citations = [{ kind: 'user', sessionId: 's1', messageId: 'm1' }];
    expect(
      buildPhilCommitInvokeArgs('mission_edit', {
        nonprofitId: 'np1',
        section: 'pillar',
        entityId: 'pillar-1',
        field: 'name',
        newValue: 'Youth literacy',
        rationale: 'Refined per board.',
        citations,
      }),
    ).toEqual({
      action: 'mission_edit',
      nonprofitId: 'np1',
      section: 'pillar',
      field: 'name',
      newValue: 'Youth literacy',
      rationale: 'Refined per board.',
      citations,
      entityId: 'pillar-1',
    });
  });
});

describe('buildPhilCommitInvokeArgs expense_categorize', () => {
  it('builds the body with the transaction and the human-chosen class', () => {
    expect(
      buildPhilCommitInvokeArgs('expense_categorize', {
        nonprofitId: 'np1',
        transactionId: 'txn-1',
        functionType: 'program',
      }),
    ).toEqual({
      action: 'expense_categorize',
      nonprofitId: 'np1',
      transactionId: 'txn-1',
      functionType: 'program',
    });
  });
});

describe('readPhilCommitOutcome', () => {
  it('reads expense_categorize success from `categorized`, not `approved`', () => {
    expect(
      readPhilCommitOutcome('expense_categorize', { categorized: true, text: 'Tagged.' }),
    ).toEqual({ ok: true, disabled: false, text: 'Tagged.' });
  });

  it('reports NOT ok when the gated update matched no row', () => {
    // How a deleted or foreign row surfaces: the action returns 200 with
    // categorized:false. Reading `approved` here would claim a write that never
    // happened, which is the one thing this card must never do.
    const out = readPhilCommitOutcome('expense_categorize', {
      categorized: false,
      text: 'I could not find that transaction.',
    });
    expect(out.ok).toBe(false);
    expect(out.disabled).toBe(false);
  });

  it('does not treat an `approved` flag as an expense_categorize success', () => {
    expect(readPhilCommitOutcome('expense_categorize', { approved: true }).ok).toBe(false);
  });

  it('surfaces the disabled marker honestly for expense_categorize', () => {
    const out = readPhilCommitOutcome('expense_categorize', { disabled: true });
    expect(out).toEqual({ ok: false, disabled: true, text: 'Phil v3 runtime is disabled.' });
  });

  it('reports ok only when the endpoint-specific write flag is true', () => {
    expect(readPhilCommitOutcome('grant_submit', { submitted: true, text: 'Submitted.' })).toEqual({
      ok: true,
      disabled: false,
      text: 'Submitted.',
    });
    expect(readPhilCommitOutcome('grant_outcome', { recorded: true, text: 'Recorded.' }).ok).toBe(
      true,
    );
    expect(readPhilCommitOutcome('mission_seed', { applied: true, text: 'Seeded.' }).ok).toBe(true);
    expect(readPhilCommitOutcome('mission_edit', { applied: true, text: 'Saved.' }).ok).toBe(true);
  });

  it('is not-ok when the write flag is false (a refused / raced write claims nothing)', () => {
    expect(
      readPhilCommitOutcome('grant_submit', {
        submitted: false,
        decision: 'already_submitted',
        text: 'x',
      }).ok,
    ).toBe(false);
  });

  it('surfaces a disabled runtime honestly as not-ok', () => {
    const outcome = readPhilCommitOutcome('grant_submit', {
      disabled: true,
      submitted: false,
      text: 'Phil v3 runtime is disabled.',
    });
    expect(outcome).toEqual({ ok: false, disabled: true, text: 'Phil v3 runtime is disabled.' });
  });

  it('fails closed on a malformed body', () => {
    expect(readPhilCommitOutcome('grant_submit', null).ok).toBe(false);
    expect(readPhilCommitOutcome('grant_submit', 'nope').ok).toBe(false);
  });
});
