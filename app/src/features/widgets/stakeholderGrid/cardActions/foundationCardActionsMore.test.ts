import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearinghouseApi, foundationGmsApi, roomsForStakeholder } from '@api';
import {
  FOUNDATION_CARD_ACTIONS_MORE,
  scenarioAward,
  toCents,
  tryLive,
  usd,
  val,
} from './foundationCardActionsMore';
import type { CardActionExecutionContext } from './cardActionTypes';

function buildFoundationContext(
  cardKey: string,
  formValues: Record<string, string> = {},
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  const card =
    roomsForStakeholder('foundation')
      .flatMap((room) => room.cards)
      .find((entry) => entry.key === cardKey) ?? roomsForStakeholder('foundation')[0].cards[0];
  return {
    principalKind: 'foundation',
    principalId: 'fdn-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:foundation',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'Bay Area Community Foundation',
    card,
    data: null,
    formValues,
    ...overrides,
  };
}

describe('foundationCardActionsMore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('formats foundation dollars, scenario awards, and skips live calls in preview scope', async () => {
    expect(usd(7500000)).toBe('$75,000');
    expect(toCents('50000', 1000)).toBe(5000000);
    const ctx = buildFoundationContext('payout-pace', { note: '  Board cycle  ' });
    expect(val(ctx, 'note', 'fallback')).toBe('Board cycle');
    expect(scenarioAward(ctx, 5000000, 2026).award_amount_cents).toBe(5000000);
    expect(await tryLive(ctx, async () => 'should-not-run')).toBeNull();
  });

  it('executes every secondary Foundation room action spec end-to-end in preview scope', async () => {
    expect(FOUNDATION_CARD_ACTIONS_MORE.length).toBeGreaterThan(0);
    for (const spec of FOUNDATION_CARD_ACTIONS_MORE) {
      const defaults: Record<string, string> = {};
      for (const field of spec.fields ?? []) {
        defaults[field.key] = field.defaultValue;
      }
      const ctx = buildFoundationContext(spec.cardKeys[0] ?? '', defaults);
      expect(spec.buildEnvelope(ctx).title.length).toBeGreaterThan(0);
      const outcome = await spec.execute(ctx);
      expect(outcome.ok).toBe(true);
      expect(outcome.appendedRow).toBeDefined();
    }
  });

  it('fails closed on live scopes when target nonprofit is missing or snapshot freeze errors', async () => {
    const clarifySpec = FOUNDATION_CARD_ACTIONS_MORE.find((s) =>
      s.cardKeys.includes('fnd-grantee-clarifications'),
    )!;
    const missingTargetRes = await clarifySpec.execute(
      buildFoundationContext(
        'fnd-grantee-clarifications',
        {},
        { workspaceScopeId: 'fdn-1', targetNonprofitId: null },
      ),
    );
    expect(missingTargetRes.ok).toBe(false);
    expect(missingTargetRes.errorMessage).toContain('Select a target nonprofit');

    vi.spyOn(foundationGmsApi, 'listFoundationGrantAwards').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot').mockResolvedValue({
      data: null,
      error: new Error('Snapshot freeze blocked'),
    });
    const docketSpec = FOUNDATION_CARD_ACTIONS_MORE.find((s) =>
      s.cardKeys.includes('fnd-board-docket-pack'),
    )!;
    const docketRes = await docketSpec.execute(
      buildFoundationContext(
        'fnd-board-docket-pack',
        {},
        { workspaceScopeId: 'fdn-1', targetNonprofitId: 'np-real-1' },
      ),
    );
    expect(docketRes.ok).toBe(false);
    expect(docketRes.errorMessage).toBe('Snapshot freeze blocked');
  });
});
