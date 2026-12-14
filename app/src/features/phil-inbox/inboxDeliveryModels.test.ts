import { describe, expect, it } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS } from '@api';
import {
  buildDeliveryClosedModel,
  buildDeliveryExpandedModel,
  channelModeForPrefs,
  channelSummary,
  quietPresetIdForPrefs,
} from './inboxDeliveryModels';

describe('inboxDeliveryModels', () => {
  it('derives channel mode, channel summary, and quiet preset ids from prefs', () => {
    expect(channelModeForPrefs(PHIL_NOTIFY_PREFS_DEFAULTS)).toBe('in-app');
    expect(
      channelModeForPrefs({ ...PHIL_NOTIFY_PREFS_DEFAULTS, smsEnabled: true, emailEnabled: true }),
    ).toBe('all');
    expect(channelSummary({ ...PHIL_NOTIFY_PREFS_DEFAULTS, emailEnabled: true })).toBe(
      'In-app + Email',
    );
    expect(quietPresetIdForPrefs(PHIL_NOTIFY_PREFS_DEFAULTS)).toBe('22:00-08:00');
    expect(
      quietPresetIdForPrefs({
        ...PHIL_NOTIFY_PREFS_DEFAULTS,
        quietStartMinute: 0,
        quietEndMinute: 0,
      }),
    ).toBe('off');
    expect(
      quietPresetIdForPrefs({
        ...PHIL_NOTIFY_PREFS_DEFAULTS,
        quietStartMinute: 1230,
        quietEndMinute: 400,
      }),
    ).toBe('custom');
  });

  it('builds closed and expanded delivery models and hides details in summary visibility', () => {
    const closed = buildDeliveryClosedModel(PHIL_NOTIFY_PREFS_DEFAULTS, 'full');
    expect(closed.done).toBe(3);
    expect(closed.items).toHaveLength(3);
    expect(buildDeliveryClosedModel(null, 'full').items).toEqual([]);
    expect(buildDeliveryClosedModel(PHIL_NOTIFY_PREFS_DEFAULTS, 'summary').items).toEqual([]);

    const expanded = buildDeliveryExpandedModel({
      draft: { ...PHIL_NOTIFY_PREFS_DEFAULTS, dailyCap: 7 },
      dirty: true,
      saved: false,
      saving: false,
      loading: false,
      loadError: false,
      saveError: null,
      visibility: 'full',
    });
    expect(expanded.fields).toHaveLength(4);
    expect(expanded.actions[0].disabled).toBe(false);

    const summary = buildDeliveryExpandedModel({
      draft: PHIL_NOTIFY_PREFS_DEFAULTS,
      dirty: false,
      saved: false,
      saving: false,
      loading: false,
      loadError: false,
      saveError: null,
      visibility: 'summary',
    });
    expect(summary.fields).toEqual([]);
  });
});
