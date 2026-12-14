import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearinghouseApi, roomsForStakeholder, stakeholderWorkspacesApi } from '@api';
import { NONPROFIT_MORE_CARD_ACTIONS, intVal, usd } from './nonprofitCardActionsMore';
import type { CardActionExecutionContext } from './cardActionTypes';

function buildNonprofitContext(
  cardKey: string,
  formValues: Record<string, string> = {},
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  const card =
    roomsForStakeholder('nonprofit')
      .flatMap((room) => room.cards)
      .find((entry) => entry.key === cardKey) ?? roomsForStakeholder('nonprofit')[0].cards[0];
  return {
    principalKind: 'nonprofit',
    principalId: 'np-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:nonprofit',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    card,
    data: null,
    formValues,
    ...overrides,
  };
}

describe('nonprofitCardActionsMore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses integer and USD inputs and executes all secondary Nonprofit room specs', async () => {
    expect(intVal('18', 5)).toBe(18);
    expect(intVal('invalid', 5)).toBe(5);
    expect(usd('12500', 1000)).toBe('$12,500');
    expect(NONPROFIT_MORE_CARD_ACTIONS.length).toBeGreaterThan(0);

    for (const spec of NONPROFIT_MORE_CARD_ACTIONS) {
      const defaults: Record<string, string> = {};
      for (const field of spec.fields ?? []) {
        defaults[field.key] = field.defaultValue;
      }
      const ctx = buildNonprofitContext(spec.cardKeys[0] ?? '', defaults);
      expect(spec.buildEnvelope(ctx).title.length).toBeGreaterThan(0);
      const outcome = await spec.execute(ctx);
      expect(outcome.ok).toBe(true);
      expect(outcome.appendedRow).toBeDefined();
    }
  });

  it('freezes Form 990 workpaper snapshots on live scopes and fails closed on errors', async () => {
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([]);
    const freezeSpy = vi
      .spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot')
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: new Error('Freeze failed') });

    const workpaperSpec = NONPROFIT_MORE_CARD_ACTIONS.find((s) =>
      s.cardKeys.includes('charity-990-part9-preview'),
    )!;
    const okRes = await workpaperSpec.execute(
      buildNonprofitContext(
        'charity-990-part9-preview',
        {},
        { workspaceScopeId: 'np-live-1', targetNonprofitId: 'np-live-1' },
      ),
    );
    expect(okRes.ok).toBe(true);
    expect(freezeSpy).toHaveBeenCalledTimes(1);

    const errRes = await workpaperSpec.execute(
      buildNonprofitContext(
        'charity-990-part9-preview',
        {},
        { workspaceScopeId: 'np-live-1', targetNonprofitId: 'np-live-1' },
      ),
    );
    expect(errRes.ok).toBe(false);
    expect(errRes.errorMessage).toBe('Freeze failed');
  });
});
