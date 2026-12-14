import { describe, expect, it } from 'vitest';
import { validateGrantApprovalPayload } from './validateGrantApprovalPayload';

const base = {
  applicationId: 'app-1',
  nonprofitId: 'np-1',
  reviewerRole: 'grants_lead',
  decision: 'approved',
};

describe('validateGrantApprovalPayload', () => {
  it('accepts a well-formed payload and trims the ids', () => {
    const result = validateGrantApprovalPayload({
      ...base,
      applicationId: '  app-1  ',
      nonprofitId: '  np-1  ',
      note: '  looks good  ',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.applicationId).toBe('app-1');
      expect(result.payload.nonprofitId).toBe('np-1');
      expect(result.payload.reviewerRole).toBe('grants_lead');
      expect(result.payload.decision).toBe('approved');
      expect(result.payload.note).toBe('looks good');
    }
  });

  it('rejects a non-object input', () => {
    for (const raw of [null, undefined, 'x', 42, [base]]) {
      const result = validateGrantApprovalPayload(raw);
      expect(result.ok).toBe(false);
    }
  });

  it('rejects a blank applicationId', () => {
    const result = validateGrantApprovalPayload({ ...base, applicationId: '   ' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('applicationId is required');
  });

  it('rejects a blank nonprofitId', () => {
    const result = validateGrantApprovalPayload({ ...base, nonprofitId: '' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('nonprofitId is required');
  });

  it('accepts each of the four reviewer roles', () => {
    for (const reviewerRole of ['grants_lead', 'program', 'finance', 'executive']) {
      const result = validateGrantApprovalPayload({ ...base, reviewerRole });
      expect(result.ok).toBe(true);
    }
  });

  it('rejects an unknown reviewer role', () => {
    const result = validateGrantApprovalPayload({ ...base, reviewerRole: 'board' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('reviewerRole is invalid');
  });

  it('accepts each of the three decisions', () => {
    for (const decision of ['approved', 'changes_requested', 'rejected']) {
      const result = validateGrantApprovalPayload({ ...base, decision });
      expect(result.ok).toBe(true);
    }
  });

  it('rejects an unknown decision', () => {
    const result = validateGrantApprovalPayload({ ...base, decision: 'maybe' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('decision is invalid');
  });

  it('treats the note as optional and omits an empty note', () => {
    const noNote = validateGrantApprovalPayload(base);
    expect(noNote.ok).toBe(true);
    if (noNote.ok) expect(noNote.payload.note).toBeUndefined();

    const emptyNote = validateGrantApprovalPayload({ ...base, note: '   ' });
    expect(emptyNote.ok).toBe(true);
    if (emptyNote.ok) expect(emptyNote.payload.note).toBeUndefined();
  });

  it('rejects a non-string note', () => {
    const result = validateGrantApprovalPayload({ ...base, note: 42 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('note must be a string when present');
  });

  it('never carries an actorId on the validated payload', () => {
    const result = validateGrantApprovalPayload({ ...base, actorId: 'attacker' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect((result.payload as Record<string, unknown>).actorId).toBeUndefined();
    }
  });
});
