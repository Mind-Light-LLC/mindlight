import { describe, expect, it, vi } from 'vitest';
import {
  bumpMapSignalForOrchestrationDrafts,
  bumpTabSignalForWorkItemDraft,
  spreadPhilTurnMetaFields,
  spreadTurnReceiptField,
} from './finalizeTurnWorkspaceHooks';

describe('finalizeTurnWorkspaceHooks', () => {
  it('marks answeredByBackupModel when turnDelivery or meta reports a cold-wake fallback', () => {
    expect(spreadTurnReceiptField(null, { turnDelivery: { answeredByBackup: true } })).toEqual({
      answeredByBackupModel: true,
    });
    expect(spreadTurnReceiptField({ backend: 'cold_wake_fallback' }, {})).toEqual({
      answeredByBackupModel: true,
    });
    expect(spreadTurnReceiptField({ modelId: 'phil-31b-lam-ops' }, {})).toEqual({});
  });

  it('spreads philTurnMeta only when populated', () => {
    expect(spreadPhilTurnMetaFields(null)).toEqual({});
    expect(spreadPhilTurnMetaFields({ memoryCount: 2 })).toEqual({
      philTurnMeta: { memoryCount: 2 },
    });
  });

  it('bumps phil and map tab signals for staged work items and orchestration runs', () => {
    const bump = vi.fn();
    bumpTabSignalForWorkItemDraft(bump, { kind: 'phil_work_item_draft' });
    bumpMapSignalForOrchestrationDrafts(bump, [
      { name: 'start_orchestration', ok: true, resultCapsule: { workItemCount: 3 } },
    ]);
    expect(bump).toHaveBeenCalledWith('phil', 1);
    expect(bump).toHaveBeenCalledWith('map', 1);
  });
});
