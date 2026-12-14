import { describe, it, expect, vi, beforeEach } from 'vitest';
import { analyticsApi, track } from './analytics';

vi.mock('../client', () => ({
  default: {
    insert: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('analyticsApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('track inserts an analytics event with all fields', async () => {
    api.insert.mockResolvedValueOnce({ data: {}, error: null });
    await analyticsApi.track('page_view', {
      profile_id: 'u1',
      nonprofit_id: 'np1',
      event_id: 'e1',
    });
    expect(api.insert).toHaveBeenCalledWith('analytics_events', {
      event_name: 'page_view',
      profile_id: 'u1',
      nonprofit_id: 'np1',
      event_id: 'e1',
      properties: { profile_id: 'u1', nonprofit_id: 'np1', event_id: 'e1' },
    });
  });

  it('track sets null for missing optional fields', async () => {
    api.insert.mockResolvedValueOnce({ data: {}, error: null });
    await analyticsApi.track('button_click');
    expect(api.insert).toHaveBeenCalledWith('analytics_events', {
      event_name: 'button_click',
      profile_id: null,
      nonprofit_id: null,
      event_id: null,
      properties: {},
    });
  });

  it('exported track function is the same as analyticsApi.track', () => {
    expect(track).toBe(analyticsApi.track);
  });
});
