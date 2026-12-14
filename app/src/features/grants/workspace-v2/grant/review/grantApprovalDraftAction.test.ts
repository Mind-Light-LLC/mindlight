import { describe, expect, it } from 'vitest';
import type { SignOffSubmission } from './SignOffControl';
import {
  buildGrantApprovalDraftAction,
  buildGrantApprovalPayload,
} from './grantApprovalDraftAction';

const ids = { applicationId: 'app-1', nonprofitId: 'np-1' };

function submission(overrides: Partial<SignOffSubmission> = {}): SignOffSubmission {
  return {
    reviewerRole: 'grants_lead',
    decision: 'approved',
    note: '',
    ...overrides,
  };
}

describe('buildGrantApprovalPayload', () => {
  it('trims the ids and passes the role and decision through', () => {
    const payload = buildGrantApprovalPayload(submission(), {
      applicationId: '  app-1  ',
      nonprofitId: '  np-1  ',
    });
    expect(payload.applicationId).toBe('app-1');
    expect(payload.nonprofitId).toBe('np-1');
    expect(payload.reviewerRole).toBe('grants_lead');
    expect(payload.decision).toBe('approved');
  });

  it('passes each of the four roles and three decisions through', () => {
    for (const reviewerRole of ['grants_lead', 'program', 'finance', 'executive'] as const) {
      for (const decision of ['approved', 'changes_requested', 'rejected'] as const) {
        const payload = buildGrantApprovalPayload(submission({ reviewerRole, decision }), ids);
        expect(payload.reviewerRole).toBe(reviewerRole);
        expect(payload.decision).toBe(decision);
      }
    }
  });

  it('omits an empty note and keeps a real one', () => {
    expect(buildGrantApprovalPayload(submission({ note: '' }), ids).note).toBeUndefined();
    expect(buildGrantApprovalPayload(submission({ note: '   ' }), ids).note).toBeUndefined();
    expect(buildGrantApprovalPayload(submission({ note: '  ok  ' }), ids).note).toBe('ok');
  });

  it('never carries an actorId', () => {
    const payload = buildGrantApprovalPayload(submission(), ids);
    expect((payload as Record<string, unknown>).actorId).toBeUndefined();
  });
});

describe('buildGrantApprovalDraftAction', () => {
  it('wraps the payload as { kind: grant_approval, payload }', () => {
    const draft = buildGrantApprovalDraftAction(submission({ note: 'ship it' }), ids);
    expect(draft.kind).toBe('grant_approval');
    expect(draft.payload.applicationId).toBe('app-1');
    expect(draft.payload.note).toBe('ship it');
    expect((draft.payload as Record<string, unknown>).actorId).toBeUndefined();
  });
});
