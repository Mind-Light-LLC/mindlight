import { fireEvent, render, screen } from '@testing-library/react';
import * as reactCalendly from 'react-calendly';
import { describe, expect, it, vi } from 'vitest';
import * as icsInvite from './icsInvite';
import { SchedulerSecondaryStates, type SchedulerSecondaryStatesProps } from './SchedulerStates';

type Sched = SchedulerSecondaryStatesProps['sched'];

function makeSched(overrides: Partial<Sched> = {}): Sched {
  return {
    status: 'loading',
    timeZone: 'America/Los_Angeles',
    timeZoneShort: 'PST (Los Angeles)',
    windowOffsetDays: 0,
    rangeLabel: 'Nov 16 - Nov 22',
    eventSummary: null,
    days: [],
    activeDay: null,
    selectedSlot: null,
    submitting: false,
    submitError: null,
    receipt: null,
    selectDay: vi.fn(),
    selectSlot: vi.fn(),
    stepWeek: vi.fn(),
    retry: vi.fn(),
    bookSelectedSlot: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('SchedulerSecondaryStates', () => {
  it('renders native calendar actions, optional Calendly links, and Done on confirmed state', () => {
    const downloadSpy = vi
      .spyOn(icsInvite, 'downloadIcsInvite')
      .mockImplementation(() => undefined);
    const onClose = vi.fn();
    const sched = makeSched({
      status: 'confirmed',
      receipt: {
        uri: 'mindlight://booking/1',
        startTime: '2026-11-17T18:00:00.000Z',
        endTime: '2026-11-17T18:30:00.000Z',
        cancelUrl: 'https://calendly.com/cancellations/inv_1',
        rescheduleUrl: 'https://calendly.com/reschedulings/inv_1',
        status: 'active',
        eventName: 'Mind Light Discovery Call',
        durationMinutes: 30,
        locationLabel: 'Video call',
      },
    });

    render(
      <SchedulerSecondaryStates sched={sched} email="jordan@bayareaorg.org" onClose={onClose} />,
    );

    expect(screen.getByText('Confirmed: Mind Light Discovery Call')).toBeInTheDocument();
    const googleLink = screen.getByRole('link', { name: 'Add to Google Calendar' });
    expect(googleLink).toHaveAttribute(
      'href',
      expect.stringContaining('https://calendar.google.com/calendar/render?'),
    );
    expect(googleLink).toHaveAttribute('target', '_blank');
    expect(googleLink).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(screen.getByRole('button', { name: 'Download .ics invite' }));
    expect(downloadSpy).toHaveBeenCalledWith(sched.receipt, 'jordan@bayareaorg.org');

    expect(screen.getByRole('link', { name: 'Reschedule' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cancel booking' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    downloadSpy.mockRestore();
  });

  it('renders a native Mind Light retry card instead of an iframe on unexpected error state', () => {
    const retry = vi.fn();
    const { container } = render(
      <SchedulerSecondaryStates sched={makeSched({ status: 'error', retry })} email="" />,
    );

    expect(reactCalendly.InlineWidget).toBeDefined();
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('Could not load open meeting times')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
