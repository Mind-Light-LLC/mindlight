import { describe, it, expect, vi } from 'vitest';
import { isServerRunDraft, runWorkItemOnServer } from './serverRunWorkItem';
import { canExecuteWorkItemDraft } from './canExecuteWorkItemDraft';

const serverDraft = {
  kind: 'phil_staged_action',
  capabilityName: 'grant_submit',
  executable: true,
  executor: 'edge_action',
  runOn: 'server',
  taskAction: { target: 'grant_submit', args: { grantId: 'app-7' } },
};

describe('isServerRunDraft', () => {
  it('needs all three markers', () => {
    expect(isServerRunDraft(serverDraft)).toBe(true);
    expect(isServerRunDraft({ ...serverDraft, executable: false })).toBe(false);
    expect(isServerRunDraft({ ...serverDraft, runOn: undefined })).toBe(false);
    expect(isServerRunDraft({ ...serverDraft, executor: 'world_model' })).toBe(false);
    expect(isServerRunDraft(null)).toBe(false);
    expect(isServerRunDraft([serverDraft])).toBe(false);
  });

  it('makes the inbox offer Approve and Run for a server-run row', () => {
    expect(canExecuteWorkItemDraft({ id: 'wi-1', draft_action: serverDraft })).toBe(true);
    expect(
      canExecuteWorkItemDraft({ id: 'wi-1', draft_action: { ...serverDraft, executable: false } }),
    ).toBe(false);
  });
});

describe('runWorkItemOnServer', () => {
  const item = { id: 'wi-1', entity_version: 4, capability_key: 'grant_submit' };

  it('asks phil-ops to run the item with its entity version, and reports success', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { status: 'executed' }, error: null });
    const result = await runWorkItemOnServer(item, invoke);
    expect(invoke).toHaveBeenCalledWith('phil-ops', {
      action: 'work-item-run',
      workItemId: 'wi-1',
      expectedEntityVersion: 4,
    });
    expect(result.success).toBe(true);
    expect(result.executedActionName).toBe('grant_submit');
  });

  it('reports a failed run with the server reason; the approval stands', async () => {
    const invoke = vi.fn().mockResolvedValue({
      data: { status: 'approved', resolution_note: 'not_approved' },
      error: null,
    });
    const result = await runWorkItemOnServer(item, invoke);
    expect(result.success).toBe(false);
    expect(result.message).toBe('not_approved');
  });

  it('surfaces a refusal and never throws', async () => {
    const refused = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'This item was already decided or is running.' },
    });
    expect((await runWorkItemOnServer(item, refused)).message).toBe(
      'This item was already decided or is running.',
    );
    const thrown = vi.fn().mockRejectedValue(new Error('network'));
    expect((await runWorkItemOnServer(item, thrown)).success).toBe(false);
  });
});
