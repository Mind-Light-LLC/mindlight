import { describe, expect, it } from 'vitest';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { goLiveChecklistModel, goLiveSummary } from './goLiveFace';

describe('goLiveFace', () => {
  it('computes summary and ChecklistModel across empty, locked, loading, failed, ready, and summary visibility', () => {
    expect(
      goLiveChecklistModel(compliancePageFixture({ nonprofitId: null }), { visibility: 'full' }),
    ).toEqual({
      done: 0,
      total: 0,
      items: [],
      zeroLine: 'No organization is open.',
    });

    const locked = compliancePageFixture();
    expect(goLiveSummary(locked).headline).toBe('Locked until verified');
    const lockedModel = goLiveChecklistModel(locked, { visibility: 'full' });
    expect(lockedModel.done).toBe(0);
    expect(lockedModel.total).toBe(2);
    expect(lockedModel.items.map((item) => [item.id, item.state, item.status?.label])).toEqual([
      ['map-publishing', 'blocked', 'Locked until verified'],
      ['donations', 'blocked', 'Locked'],
    ]);

    const loadingListing = compliancePageFixture({
      orgVerified: true,
      nonprofit: { allow_donations: true, charges_enabled: true },
      reads: { ...locked.reads, listing: { state: 'loading', error: null } },
    });
    const loadingModel = goLiveChecklistModel(loadingListing, { visibility: 'full' });
    expect(loadingModel.done).toBe(1);
    expect(loadingModel.items).toEqual([
      expect.objectContaining({
        id: 'map-publishing',
        state: 'todo',
        status: { label: 'Checking listing', tone: 'quiet' },
      }),
      expect.objectContaining({
        id: 'donations',
        state: 'done',
        status: { label: 'On', tone: 'ok' },
      }),
    ]);

    const failedListing = compliancePageFixture({
      orgVerified: true,
      reads: { ...locked.reads, listing: { state: 'failed', error: 'Listing unavailable.' } },
    });
    const failedModel = goLiveChecklistModel(failedListing, { visibility: 'full' });
    expect(failedModel.items[0]).toMatchObject({
      id: 'map-publishing',
      state: 'blocked',
      detail: 'Listing unavailable.',
      status: { label: 'Listing check failed', tone: 'danger' },
    });

    const live = compliancePageFixture({
      orgVerified: true,
      nonprofit: { allow_donations: true, charges_enabled: true },
      mapPresence: { is_published: true },
    });
    const liveModel = goLiveChecklistModel(live, { visibility: 'full' });
    expect(liveModel.done).toBe(2);
    expect(liveModel.items.every((item) => item.state === 'done')).toBe(true);

    expect(goLiveChecklistModel(live, { visibility: 'summary' })).toEqual({
      done: 2,
      total: 2,
      items: [],
      zeroLine: 'No go-live gates on record.',
    });
  });
});
