import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { AttendeeCheckinTable, type AttendeeRecord } from './AttendeeCheckinTable';

const mockAttendees: AttendeeRecord[] = [
  {
    id: 'att-1',
    eventId: 'ev-1',
    name: 'Alice Walker',
    email: 'alice@example.com',
    status: 'committed',
    paddleNumber: '101',
    tableNumber: '4',
  },
  {
    id: 'att-2',
    eventId: 'ev-1',
    name: 'Bob Ross',
    email: 'bob@example.com',
    status: 'checked_in',
    paddleNumber: '102',
    tableNumber: '4',
    checkedInAt: '6:30 PM',
  },
];

describe('AttendeeCheckinTable', () => {
  it('renders guest list with names, table, and paddle', () => {
    render(
      <AttendeeCheckinTable
        attendees={mockAttendees}
        onCheckIn={vi.fn()}
        onUndoCheckIn={vi.fn()}
        onUpdatePaddle={vi.fn()}
      />,
    );

    expect(screen.getByText('Alice Walker')).toBeDefined();
    expect(screen.getByText('Bob Ross')).toBeDefined();
    expect(screen.getAllByText('Table 4').length).toBe(2);
    expect(screen.getByText('101')).toBeDefined();
    expect(screen.getByText('102')).toBeDefined();
  });

  it('triggers check-in callback when Check In button clicked', () => {
    const handleCheckIn = vi.fn();
    render(
      <AttendeeCheckinTable
        attendees={mockAttendees}
        onCheckIn={handleCheckIn}
        onUndoCheckIn={vi.fn()}
        onUpdatePaddle={vi.fn()}
      />,
    );

    const checkInBtn = screen.getByText('Check In');
    fireEvent.click(checkInBtn);
    expect(handleCheckIn).toHaveBeenCalledWith('att-1', '101');
  });

  it('triggers undo callback when Undo button clicked', () => {
    const handleUndo = vi.fn();
    render(
      <AttendeeCheckinTable
        attendees={mockAttendees}
        onCheckIn={vi.fn()}
        onUndoCheckIn={handleUndo}
        onUpdatePaddle={vi.fn()}
      />,
    );

    const undoBtn = screen.getByText('Undo');
    fireEvent.click(undoBtn);
    expect(handleUndo).toHaveBeenCalledWith('att-2');
  });

  it('filters guests when search input is typed', () => {
    render(
      <AttendeeCheckinTable
        attendees={mockAttendees}
        onCheckIn={vi.fn()}
        onUndoCheckIn={vi.fn()}
        onUpdatePaddle={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText('Search by name, email, paddle # or table...');
    fireEvent.change(input, { target: { value: 'Alice' } });

    expect(screen.getByText('Alice Walker')).toBeDefined();
    expect(screen.queryByText('Bob Ross')).toBeNull();
  });
});
