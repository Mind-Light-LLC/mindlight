import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearinghouseApi, roomsForStakeholder, type BilateralArtifactSnapshot } from '@api';
import { CORPORATE_CARD_ACTIONS } from './corporateCardActions';
import { buildCorporateCardActionsMore } from './corporateCardActionsMore';
import type { CardActionExecutionContext } from './cardActionTypes';

function buildCorporateContext(
  _cardKey: string,
  formValues: Record<string, string> = {},
): CardActionExecutionContext {
  const card = roomsForStakeholder('corporate')[0].cards[0];
  return {
    principalKind: 'corporate',
    principalId: 'corp-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:corporate',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'Pacific Horizon CSR',
    card,
    data: null,
    formValues,
  };
}

describe('corporateCardActionsMore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds envelopes and executes preview mutations across all secondary Corporate CSR rooms', async () => {
    expect(CORPORATE_CARD_ACTIONS.length).toBeGreaterThan(0);
    const specs = buildCorporateCardActionsMore();
    expect(specs.length).toBeGreaterThan(0);
    for (const spec of specs) {
      const defaults: Record<string, string> = {};
      for (const field of spec.fields ?? []) {
        defaults[field.key] = field.defaultValue;
      }
      const ctx = buildCorporateContext(spec.id, defaults);
      const envelope = spec.buildEnvelope(ctx);
      expect(envelope.title.length).toBeGreaterThan(0);
      const res = await spec.execute(ctx);
      expect(res.ok).toBe(true);
      expect(res.appendedRow).toBeDefined();
    }
  });

  it('fails closed when a live secondary snapshot freeze errors and attaches revoke undo on success', async () => {
    const briefSpec = buildCorporateCardActionsMore().find((s) =>
      s.cardKeys.includes('corp-board-deck-brief'),
    )!;
    const freezeSpy = vi
      .spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot')
      .mockResolvedValueOnce({ data: null, error: new Error('Snapshot freeze blocked') })
      .mockResolvedValueOnce({
        data: { id: 'snap-brief-1' } as BilateralArtifactSnapshot,
        error: null,
      });
    const revokeSpy = vi.spyOn(clearinghouseApi, 'revokeBilateralSnapshot').mockResolvedValue({
      data: { id: 'snap-brief-1' } as BilateralArtifactSnapshot,
      error: null,
    });

    const liveCtx = {
      ...buildCorporateContext('corp-board-deck-brief'),
      workspaceScopeId: 'corp-1',
    };
    const failed = await briefSpec.execute(liveCtx);
    expect(failed.ok).toBe(false);
    expect(failed.errorMessage).toBe('Snapshot freeze blocked');

    const ok = await briefSpec.execute(liveCtx);
    expect(ok.ok).toBe(true);
    expect(freezeSpy).toHaveBeenCalledTimes(2);
    expect((await ok.undo?.())?.ok).toBe(true);
    expect(revokeSpy).toHaveBeenCalledWith('snap-brief-1');
  });
});
