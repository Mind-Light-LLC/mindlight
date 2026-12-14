import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearinghouseApi, foundationGmsApi, roomsForStakeholder } from '@api';
import type { CardActionExecutionContext } from './cardActionTypes';
import {
  buildFoundationScenarioAward,
  fetchLiveFoundationAwards,
  fetchLiveFoundationTranches,
  fetchLiveGranteeRoom,
  logFoundationSiteVisit,
  parseFoundationFields,
  tryFoundationLive,
} from './wave1FoundationHelpers';

function makeFoundationCtx(
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'foundation',
    principalId: 'prin-fnd-1',
    workspaceScopeId: 'prin-fnd-1',
    targetNonprofitId: 'np-target-1',
    orgName: 'San Lorenzo Family Help Center',
    card: roomsForStakeholder('foundation')[0].cards[0],
    data: null,
    formValues: {},
    ...overrides,
  };
}

describe('wave1FoundationHelpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses foundation text, number, and select field specs', () => {
    expect(parseFoundationFields('')).toEqual([]);
    const fields = parseFoundationFields(
      't|title|Title|Open Call&&n|pool|Pool|50000&&s|mode|Mode|a|a=Option A;b=Option B',
    );
    expect(fields).toHaveLength(3);
    expect(fields[0]).toMatchObject({ key: 'title', kind: 'text', defaultValue: 'Open Call' });
    expect(fields[1]).toMatchObject({ key: 'pool', kind: 'number', defaultValue: '50000' });
    expect(fields[2]).toMatchObject({
      key: 'mode',
      kind: 'select',
      options: [
        { value: 'a', label: 'Option A' },
        { value: 'b', label: 'Option B' },
      ],
    });
  });

  it('short-circuits tryFoundationLive in preview scope and throws on { error } in live scope', async () => {
    const previewCtx = makeFoundationCtx({
      workspaceScopeId: 'mind-light-test-nonprofit:preview:foundation',
    });
    expect(
      await tryFoundationLive(previewCtx, async () => ({ data: 'x', error: null })),
    ).toBeNull();

    const liveCtx = makeFoundationCtx();
    await expect(
      tryFoundationLive(liveCtx, async () => ({
        data: null,
        error: new Error('GMS write failed'),
      })),
    ).rejects.toThrow('GMS write failed');
  });

  it('builds scenario awards safely and fetches live awards, tranches, room, and site visits', async () => {
    const liveCtx = makeFoundationCtx();
    const award = buildFoundationScenarioAward(liveCtx, 2500000, 2026);
    expect(award.foundation_principal_id).toBe('prin-fnd-1');
    expect(award.nonprofit_id).toBe('np-target-1');
    expect(() =>
      buildFoundationScenarioAward(makeFoundationCtx({ targetNonprofitId: null }), 1000, 2026),
    ).toThrow(/Select a target nonprofit/);

    vi.spyOn(foundationGmsApi, 'listFoundationGrantAwards').mockResolvedValue({
      data: [award],
      error: null,
    });
    vi.spyOn(foundationGmsApi, 'listFoundationGrantTranches').mockResolvedValue({
      data: [],
      error: null,
    });
    const roomSpy = vi
      .spyOn(clearinghouseApi, 'projectGranteeRoom')
      .mockResolvedValue({ data: null, error: null });
    const visitSpy = vi
      .spyOn(foundationGmsApi, 'createFoundationSiteVisit')
      .mockResolvedValue({ data: null, error: null });

    expect(await fetchLiveFoundationAwards(liveCtx)).toHaveLength(1);
    expect(await fetchLiveFoundationTranches(liveCtx)).toEqual([]);
    await fetchLiveGranteeRoom(liveCtx);
    expect(roomSpy).toHaveBeenCalledWith('prin-fnd-1', 'np-target-1');

    await logFoundationSiteVisit(liveCtx, 'Q4 Walkthrough', { locationLabel: 'Oakland' });
    expect(visitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        foundationPrincipalId: 'prin-fnd-1',
        nonprofitId: 'np-target-1',
        visitTitle: 'Q4 Walkthrough',
      }),
    );
  });
});
