import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { eventsApi } from '@/api';
import EventStageScreen from './EventStageScreen';

vi.mock('@/api', () => ({
  eventsApi: {
    getWithNonprofit: vi.fn(),
  },
}));

describe('EventStageScreen', () => {
  beforeEach(() => {
    vi.mocked(eventsApi.getWithNonprofit).mockResolvedValue({
      data: {
        id: 'ev-123',
        title: 'Annual Gala 2026',
        event_date: '2026-10-15',
        location: 'Grand Ballroom',
        nonprofits: {
          id: 'np-1',
          name: 'Mind Light Partner Foundation',
        },
      },
      error: null,
    });
  });

  it('renders goal thermometer and live pledge ticker stream', async () => {
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/events/ev-123/stage']}>
          <Routes>
            <Route path="/events/:id/stage" element={<EventStageScreen />} />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(screen.getByText('Pledges on this stage')).toBeDefined();
    expect(screen.getByText('Live Paddle & Pledge Stream')).toBeDefined();
    expect(screen.getByText('No giving code is saved for this event')).toBeDefined();
    expect(screen.getByText('No pledges have come in on this stage.')).toBeDefined();
    expect(screen.getByText('Annual Gala 2026')).toBeDefined();
    expect(screen.queryByText('The Sterling Family Foundation')).toBeNull();
    expect(screen.queryByText('$25,000')).toBeNull();
  });
});
