import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getAvailabilityMock = vi.fn();
const bookSlotMock = vi.fn();
const sendContactInquiryMock = vi.fn();

vi.mock('@api/domains/scheduling', () => ({
  schedulingApi: {
    getAvailability: (...args: unknown[]) => getAvailabilityMock(...args),
    bookSlot: (...args: unknown[]) => bookSlotMock(...args),
  },
}));

vi.mock('@api/domains/email', () => ({
  emailApi: {
    sendContactInquiry: (...args: unknown[]) => sendContactInquiryMock(...args),
  },
}));

import {
  clearScheduleAvailabilityCache,
  MindLightScheduler,
  prefetchScheduleAvailability,
  type MindLightSchedulerProps,
  type SchedulerDayGroup,
  type SchedulerStatus,
  type SchedulerTone,
} from '../index';

const SAMPLE_PROPS: Pick<MindLightSchedulerProps, 'tone'> & {
  tone: SchedulerTone;
  statusHint?: SchedulerStatus;
  sampleDay?: SchedulerDayGroup;
} = { tone: 'night' };

const CALENDLY_URL = 'https://calendly.com/dishant-mindlight/30min';

/**
 * Up to eleven times, five minutes apart from 12:05 UTC on a November day. That
 * window crosses midnight in no real time zone, so the times group onto one day
 * wherever the test runs.
 */
function sameDaySlots(count: number, dayOfMonth: number) {
  return Array.from({ length: count }, (_, i) => ({
    startTime: new Date(Date.UTC(2026, 10, dayOfMonth, 12, 5 + i * 5)).toISOString(),
    schedulingUrl: `${CALENDLY_URL}/${dayOfMonth}-${i}`,
  }));
}

function availabilityWith(slots: ReturnType<typeof sameDaySlots>) {
  return { ok: true, configured: true, calendlyUrl: CALENDLY_URL, slots };
}

const timeButtons = () =>
  within(screen.getByRole('group', { name: 'Available time slots' })).getAllByRole('button');

describe('MindLightScheduler', () => {
  beforeEach(() => {
    clearScheduleAvailabilityCache();
    getAvailabilityMock.mockReset();
    bookSlotMock.mockReset();
    sendContactInquiryMock.mockReset();
  });

  it('renders native 3-step glassmorphic slots, forwards organization and notes, and confirms in place', async () => {
    getAvailabilityMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      calendlyUrl: CALENDLY_URL,
      eventType: {
        uri: 'https://api.calendly.com/event_types/et_1',
        name: 'Mind Light Introductory Call',
        durationMinutes: 30,
        locationLabel: 'Google Meet video call',
      },
      slots: [
        {
          startTime: '2026-11-17T18:00:00.000Z',
          schedulingUrl: `${CALENDLY_URL}/1`,
        },
        {
          startTime: '2026-11-17T19:30:00.000Z',
          schedulingUrl: `${CALENDLY_URL}/2`,
        },
      ],
    });
    bookSlotMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      booked: true,
      booking: {
        uri: 'https://api.calendly.com/scheduled_events/ev_1/invitees/inv_1',
        startTime: '2026-11-17T18:00:00.000Z',
        endTime: '2026-11-17T18:30:00.000Z',
        cancelUrl: 'https://calendly.com/cancellations/inv_1',
        rescheduleUrl: 'https://calendly.com/reschedulings/inv_1',
        status: 'active',
        eventName: 'Mind Light Introductory Call',
        durationMinutes: 30,
        locationLabel: 'Google Meet video call',
      },
    });

    render(
      <MindLightScheduler
        calendlyUrl={CALENDLY_URL}
        title="Enterprise · Choose a time to meet"
        tone={SAMPLE_PROPS.tone}
        onClose={vi.fn()}
      />,
    );

    const confirmBtn = await screen.findByRole('button', {
      name: /Confirm ·/i,
    });
    expect(screen.getByText('1. Choose a day')).toBeInTheDocument();
    expect(screen.getByText('2. Pick a time')).toBeInTheDocument();
    expect(screen.getByText('3. Your details')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Your name/i), {
      target: { value: 'Jordan Rivera' },
    });
    fireEvent.change(screen.getByLabelText(/Work email/i), {
      target: { value: 'jordan@bayareaorg.org' },
    });
    fireEvent.change(screen.getByLabelText(/Organization/i), {
      target: { value: 'Bay Area Community Org' },
    });
    fireEvent.change(screen.getByLabelText(/Notes/i), {
      target: { value: 'Grant reporting obligations' },
    });
    fireEvent.click(confirmBtn);

    await waitFor(() =>
      expect(bookSlotMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Jordan Rivera',
          email: 'jordan@bayareaorg.org',
          organization: 'Bay Area Community Org',
          notes: 'Grant reporting obligations',
        }),
      ),
    );
    expect(await screen.findByText(/Confirmed: Mind Light Introductory Call/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add to Google Calendar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download .ics invite' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Reschedule/i })).toHaveAttribute(
      'href',
      'https://calendly.com/reschedulings/inv_1',
    );
  });

  it('validates required inputs on submit and routes focus to the first invalid control', async () => {
    getAvailabilityMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      calendlyUrl: CALENDLY_URL,
      slots: [{ startTime: '2026-11-17T18:00:00.000Z', schedulingUrl: CALENDLY_URL }],
    });

    render(<MindLightScheduler calendlyUrl={CALENDLY_URL} tone="night" />);
    const confirmBtn = await screen.findByRole('button', {
      name: /Confirm ·/i,
    });
    const nameInput = screen.getByLabelText(/Your name/i);
    expect(nameInput).toHaveAttribute('aria-invalid', 'false');

    fireEvent.click(confirmBtn);
    expect(bookSlotMock).not.toHaveBeenCalled();
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(nameInput);
  });

  it('renders native Mind Light 3-step scheduler instead of an external iframe when token is missing', async () => {
    getAvailabilityMock.mockResolvedValueOnce({
      ok: true,
      configured: false,
      reason: 'missing_token',
      calendlyUrl: CALENDLY_URL,
      slots: [],
    });
    bookSlotMock.mockResolvedValueOnce({
      ok: false,
      configured: false,
      reason: 'missing_token',
    });
    sendContactInquiryMock.mockResolvedValueOnce({ data: { id: 'em_1' }, error: null });

    const { container } = render(<MindLightScheduler calendlyUrl={CALENDLY_URL} tone="night" />);

    const confirmBtn = await screen.findByRole('button', { name: /Confirm ·/i });
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('1. Choose a day')).toBeInTheDocument();
    expect(screen.getByText('2. Pick a time')).toBeInTheDocument();
    expect(screen.getByText('3. Your details')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Your name/i), {
      target: { value: 'Jordan Rivera' },
    });
    fireEvent.change(screen.getByLabelText(/Work email/i), {
      target: { value: 'jordan@bayareaorg.org' },
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(sendContactInquiryMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Confirmed: Mind Light Discovery Call')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add to Google Calendar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download .ics invite' })).toBeInTheDocument();
  });

  it('shows a busy day eight times at a time, says how many wait, and reveals them', async () => {
    getAvailabilityMock.mockResolvedValueOnce(
      availabilityWith([...sameDaySlots(11, 17), ...sameDaySlots(10, 18)]),
    );

    render(<MindLightScheduler calendlyUrl={CALENDLY_URL} tone="night" />);

    await screen.findByRole('group', { name: 'Available time slots' });
    expect(timeButtons()).toHaveLength(8);

    fireEvent.click(screen.getByRole('button', { name: 'Show 3 more times' }));

    expect(timeButtons()).toHaveLength(11);
    expect(document.activeElement).toBe(timeButtons()[8]);
    expect(screen.queryByRole('button', { name: /more times?$/ })).not.toBeInTheDocument();

    const dayGroup = screen.getByRole('group', { name: 'Available days' });
    fireEvent.click(within(dayGroup).getByRole('button', { name: /10 slots/ }));

    expect(timeButtons()).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'Show 2 more times' })).toBeInTheDocument();
  });

  it('renders open slots on the very first paint without a loading skeleton once prefetched', async () => {
    const futureIso = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    getAvailabilityMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      calendlyUrl: CALENDLY_URL,
      windowStart: new Date(Date.now() + 120_000).toISOString(),
      windowEnd: new Date(Date.now() + 7 * 24 * 60 * 60_000).toISOString(),
      slots: [{ startTime: futureIso, schedulingUrl: CALENDLY_URL }],
    });

    await prefetchScheduleAvailability(CALENDLY_URL);
    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);

    render(<MindLightScheduler calendlyUrl={CALENDLY_URL} tone="night" />);

    expect(screen.queryByLabelText('Loading open times')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm ·/i })).toBeInTheDocument();
    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);
  });
});
