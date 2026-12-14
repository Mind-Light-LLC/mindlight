import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SchedulerDetailsForm, type SchedulerDetailsFormProps } from './SchedulerDetailsForm';
import type { SchedulerDayGroup } from './schedulerTypes';

type Sched = SchedulerDetailsFormProps['sched'];

const SAMPLE_DAY: SchedulerDayGroup = {
  dateKey: '2026-11-17',
  weekdayShort: 'Tue',
  monthDayLabel: 'Nov 17',
  fullDateLabel: 'Tuesday, Nov 17',
  slots: [
    {
      startTime: '2026-11-17T18:00:00.000Z',
      schedulingUrl: 'https://calendly.com/dishant-mindlight/30min',
      timeLabel: '10:00 AM',
    },
  ],
};

function makeSched(overrides: Partial<Sched> = {}): Sched {
  return {
    status: 'ready',
    timeZone: 'America/Los_Angeles',
    timeZoneShort: 'PST (Los Angeles)',
    windowOffsetDays: 0,
    rangeLabel: 'Nov 16 - Nov 22',
    eventSummary: null,
    days: [SAMPLE_DAY],
    activeDay: SAMPLE_DAY,
    selectedSlot: SAMPLE_DAY.slots[0],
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

describe('SchedulerDetailsForm', () => {
  it('announces validation errors, focuses the invalid input, and clears errors once fixed', () => {
    const onLiveAnnounce = vi.fn();
    const onNameChange = vi.fn();
    const onEmailChange = vi.fn();
    const sched = makeSched();

    const { rerender } = render(
      <SchedulerDetailsForm
        sched={sched}
        activeDay={SAMPLE_DAY}
        name=""
        onNameChange={onNameChange}
        email="bad-email"
        onEmailChange={onEmailChange}
        organization=""
        onOrganizationChange={vi.fn()}
        notes=""
        onNotesChange={vi.fn()}
        onLiveAnnounce={onLiveAnnounce}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: 'Confirm · Nov 17 at 10:00 AM' });
    fireEvent.click(submitBtn);

    const nameInput = screen.getByLabelText(/Your name/i);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(nameInput);
    expect(sched.bookSelectedSlot).not.toHaveBeenCalled();
    expect(onLiveAnnounce).toHaveBeenCalled();

    rerender(
      <SchedulerDetailsForm
        sched={sched}
        activeDay={SAMPLE_DAY}
        name="Jordan Rivera"
        onNameChange={onNameChange}
        email="bad-email"
        onEmailChange={onEmailChange}
        organization=""
        onOrganizationChange={vi.fn()}
        notes=""
        onNotesChange={vi.fn()}
        onLiveAnnounce={onLiveAnnounce}
      />,
    );

    fireEvent.click(submitBtn);
    const emailInput = screen.getByLabelText(/Work email/i);
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(emailInput);
  });

  it('trims inputs and submits optional organization and notes to bookSelectedSlot', () => {
    const bookSelectedSlot = vi.fn(async () => undefined);
    const sched = makeSched({ bookSelectedSlot });

    render(
      <SchedulerDetailsForm
        sched={sched}
        activeDay={SAMPLE_DAY}
        name="  Jordan Rivera  "
        onNameChange={vi.fn()}
        email="  jordan@bayareaorg.org  "
        onEmailChange={vi.fn()}
        organization="  Bay Area Community Org  "
        onOrganizationChange={vi.fn()}
        notes="  CA grant compliance  "
        onNotesChange={vi.fn()}
        onLiveAnnounce={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirm · Nov 17 at 10:00 AM' }));

    expect(bookSelectedSlot).toHaveBeenCalledWith({
      name: 'Jordan Rivera',
      email: 'jordan@bayareaorg.org',
      organization: 'Bay Area Community Org',
      notes: 'CA grant compliance',
    });
  });

  it('displays submitError and disables the CTA while submitting', () => {
    const sched = makeSched({
      submitting: true,
      submitError: 'Could not confirm your meeting right now. Please try again.',
    });

    render(
      <SchedulerDetailsForm
        sched={sched}
        activeDay={SAMPLE_DAY}
        name="Jordan Rivera"
        onNameChange={vi.fn()}
        email="jordan@bayareaorg.org"
        onEmailChange={vi.fn()}
        organization=""
        onOrganizationChange={vi.fn()}
        notes=""
        onNotesChange={vi.fn()}
        onLiveAnnounce={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not confirm your meeting right now. Please try again.',
    );
    const btn = screen.getByRole('button', { name: 'Confirming your time...' });
    expect(btn).toBeDisabled();
  });
});
