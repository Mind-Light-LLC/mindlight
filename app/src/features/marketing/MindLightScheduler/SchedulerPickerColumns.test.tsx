import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SchedulerPickerColumns, type SchedulerPickerColumnsProps } from './SchedulerPickerColumns';
import type { SchedulerDayGroup } from './schedulerTypes';

type Sched = SchedulerPickerColumnsProps['sched'];

/** A day with `count` open times, labelled "Time 1" onward so each one is easy to find. */
function day(dateKey: string, count: number): SchedulerDayGroup {
  const dayOfMonth = dateKey.slice(-2);
  return {
    dateKey,
    weekdayShort: 'Day',
    monthDayLabel: `Nov ${dayOfMonth}`,
    fullDateLabel: `November ${dayOfMonth}`,
    slots: Array.from({ length: count }, (_, i) => ({
      startTime: `${dateKey}T16:${String(i * 5).padStart(2, '0')}:00.000Z`,
      schedulingUrl: `https://calendly.com/example/30min/${dateKey}-${i}`,
      timeLabel: `Time ${i + 1}`,
    })),
  };
}

function schedFor(days: SchedulerDayGroup[], activeDay: SchedulerDayGroup | null): Sched {
  return {
    status: 'ready',
    timeZone: 'America/Los_Angeles',
    timeZoneShort: 'PST (Los Angeles)',
    windowOffsetDays: 0,
    rangeLabel: 'Nov 17 - Nov 23',
    eventSummary: null,
    days,
    activeDay,
    selectedSlot: activeDay?.slots[0] ?? null,
    submitting: false,
    submitError: null,
    receipt: null,
    selectDay: vi.fn(),
    selectSlot: vi.fn(),
    stepWeek: vi.fn(),
    retry: vi.fn(),
    bookSelectedSlot: vi.fn(async () => undefined),
  };
}

const timeButtons = () =>
  within(screen.getByRole('group', { name: 'Available time slots' })).getAllByRole('button');

describe('SchedulerPickerColumns', () => {
  it('shows the first eight times of a busy day, says how many wait, and reveals them', () => {
    const busy = day('2026-11-17', 11);
    render(<SchedulerPickerColumns sched={schedFor([busy], busy)} />);

    expect(timeButtons()).toHaveLength(8);
    expect(timeButtons()[7]).toHaveTextContent('Time 8');

    fireEvent.click(screen.getByRole('button', { name: 'Show 3 more times' }));

    expect(timeButtons()).toHaveLength(11);
    expect(timeButtons()[10]).toHaveTextContent('Time 11');
    expect(document.activeElement).toBe(timeButtons()[8]);
    expect(screen.queryByRole('button', { name: /more times?$/ })).not.toBeInTheDocument();
  });

  it('holds nothing back at eight times and calls a single hidden time "1 more time"', () => {
    const eight = day('2026-11-17', 8);
    const { rerender } = render(<SchedulerPickerColumns sched={schedFor([eight], eight)} />);

    expect(timeButtons()).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /more times?$/ })).not.toBeInTheDocument();

    const nine = day('2026-11-18', 9);
    rerender(<SchedulerPickerColumns sched={schedFor([eight, nine], nine)} />);

    expect(screen.getByRole('button', { name: 'Show 1 more time' })).toBeInTheDocument();
  });

  it('opens a newly picked day folded, with its own hidden count', () => {
    const first = day('2026-11-17', 11);
    const second = day('2026-11-18', 10);
    const { rerender } = render(
      <SchedulerPickerColumns sched={schedFor([first, second], first)} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show 3 more times' }));
    expect(timeButtons()).toHaveLength(11);

    rerender(<SchedulerPickerColumns sched={schedFor([first, second], second)} />);

    expect(timeButtons()).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'Show 2 more times' })).toBeInTheDocument();
  });

  it('hands the picked time, day and week back to the schedule', () => {
    const first = day('2026-11-17', 3);
    const second = day('2026-11-18', 2);
    const sched = schedFor([first, second], first);
    render(<SchedulerPickerColumns sched={sched} />);

    fireEvent.click(screen.getByRole('button', { name: 'Time 2' }));
    expect(sched.selectSlot).toHaveBeenCalledWith(first.slots[1].startTime);

    const dayGroup = screen.getByRole('group', { name: 'Available days' });
    fireEvent.click(within(dayGroup).getAllByRole('button')[1]);
    expect(sched.selectDay).toHaveBeenCalledWith('2026-11-18');

    expect(screen.getByRole('button', { name: 'Previous 7 days' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next 7 days' }));
    expect(sched.stepWeek).toHaveBeenCalledWith(7);
  });

  it('renders nothing until there is a day to show', () => {
    const { container } = render(<SchedulerPickerColumns sched={schedFor([], null)} />);
    expect(container).toBeEmptyDOMElement();
  });
});
