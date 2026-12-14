import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useEventOrgContext } from './useEventOrgContext';

const listMock = vi.fn();
const understandingMock = vi.fn();

vi.mock('@api', () => ({
  eventsApi: { list: (...args: unknown[]) => listMock(...args) },
  impactApi: { fetchOrgUnderstanding: (...args: unknown[]) => understandingMock(...args) },
}));

describe('useEventOrgContext', () => {
  beforeEach(() => {
    listMock.mockReset();
    understandingMock.mockReset();
  });

  it('loads real previous events and org understanding for the nonprofit', async () => {
    listMock.mockResolvedValue({
      data: [
        {
          id: 'evt-1',
          title: 'Holiday Food Distribution',
          event_date: '2025-12-15T18:00:00Z',
          location: 'Hayward Pantry',
          description: 'Distribute holiday boxes.',
          event_type: 'free',
          current_attendees: 55,
        },
      ],
    });
    understandingMock.mockResolvedValue({
      ok: true,
      understanding: {
        orgName: 'San Lorenzo Family Help Center',
        causeLabel: 'Food Security · Hayward, CA',
        seasonalPattern: 'December 2026',
        facets: [{ facet: 'identity', summary: 'Distributing nutritious food in Alameda County.' }],
        recentConversations: [{ when: 'Granola · Dec 9', summary: 'Need 40 volunteers' }],
      },
    });

    const { result } = renderHook(() =>
      useEventOrgContext('atlas-us-300554038', 'San Lorenzo Family Help Center'),
    );

    await waitFor(() => {
      expect(result.current.pastEvents).toHaveLength(1);
    });
    expect(result.current.orgContext.missionSummary).toContain('nutritious food');
    expect(result.current.orgContext.recentNotes[0]?.summary).toContain('40 volunteers');
  });
});
