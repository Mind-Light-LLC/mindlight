import { describe, expect, it } from 'vitest';
import {
  assistantRowHasStructuredArtifacts,
  listPresentArtifactKinds,
} from './philArtifactRegistry';
import type { PhilProgramArtifactDraftV1 } from '../types';

describe('philArtifactRegistry', () => {
  it('lists programArtifactDraft when present', () => {
    const draft: PhilProgramArtifactDraftV1 = {
      version: 1,
      programId: 'prog-1',
      artifactType: 'donor_update',
      title: 'Donor update',
      content: { sections: [{ id: 'a', heading: 'H', bodyMarkdown: 'body' }] },
    };
    const row = {
      role: 'assistant' as const,
      content: 'ok',
      programArtifactDraft: draft,
    };
    expect(listPresentArtifactKinds(row)).toContain('programArtifactDraft');
    expect(assistantRowHasStructuredArtifacts(row)).toBe(true);
  });

  it('lists vendorArtifactDraft when present', () => {
    const row = {
      role: 'assistant' as const,
      content: 'x',
      vendorArtifactDraft: {
        version: 1 as const,
        title: 'Vendor',
        vendorName: 'Acme',
      },
    };
    expect(listPresentArtifactKinds(row)).toContain('vendorArtifactDraft');
  });

  it('returns empty when no artifacts', () => {
    const row = { role: 'assistant' as const, content: 'hi' };
    expect(listPresentArtifactKinds(row)).toEqual([]);
    expect(assistantRowHasStructuredArtifacts(row)).toBe(false);
  });

  it('detects taskActions array', () => {
    const row = {
      role: 'assistant' as const,
      content: 'ok',
      taskActions: [{ kind: 'navigate', stepIndex: 0 }],
    };
    expect(listPresentArtifactKinds(row)).toContain('taskActions');
  });

  it('lists goalDraft when present on an assistant message', () => {
    const row = {
      role: 'assistant' as const,
      content: 'Staged your Q1 revenue goal.',
      goalDraft: {
        version: 1 as const,
        name: 'Q1 Grant & Donor Revenue Goal',
        goalType: 'grants_and_gifts' as const,
        targetAmount: 350000,
        currentAmount: 142800,
        targetDate: '2027-03-31',
      },
    };
    expect(listPresentArtifactKinds(row)).toContain('goalDraft');
    expect(assistantRowHasStructuredArtifacts(row)).toBe(true);
  });
});
