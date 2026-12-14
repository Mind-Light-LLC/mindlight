import { describe, expect, it } from 'vitest';
import { resolveWorkItemDraftExecution } from './resolveWorkItemDraftExecution';

describe('resolveWorkItemDraftExecution', () => {
  it('maps canonical program-create drafts', () => {
    const r = resolveWorkItemDraftExecution('wi-1', {
      nonprofit_id: 'np-1',
      draft_action: {
        actionName: 'program-create',
        nonprofitId: 'np-1',
        payload: { name: 'Test', idempotencyKey: 'k'.repeat(12) },
      },
    });
    expect(r?.actionName).toBe('program-create');
    expect((r?.payload as { name?: string }).name).toBe('Test');
  });

  it('maps legacy website_import_queue drafts', () => {
    const r = resolveWorkItemDraftExecution('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', {
      nonprofit_id: 'np-1',
      draft_action: {
        kind: 'program-create',
        source: 'website_import_queue',
        siteUrl: 'https://x.org',
        orchestrationRunId: 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff',
        proposedProgram: {
          name: 'Food Pantry',
          description: 'Weekly',
          confidence: 0.4,
          evidence: 'PAGE',
        },
      },
    });
    expect(r?.actionName).toBe('program-create');
    expect((r?.payload as { name?: string }).name).toBe('Food Pantry');
    expect((r?.payload as { websiteImport?: { siteUrl?: string } }).websiteImport?.siteUrl).toBe(
      'https://x.org',
    );
  });
});
