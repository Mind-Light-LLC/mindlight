import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { AuctionSpotterConsoleModal } from './AuctionSpotterConsoleModal';

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

describe('AuctionSpotterConsoleModal', () => {
  it('renders spotter inputs and presets when open', () => {
    render(<AuctionSpotterConsoleModal isOpen={true} onClose={vi.fn()} eventId="ev-1" />);

    expect(screen.getByRole('dialog', { name: 'Live Gala Spotter Console' })).toBeDefined();
    expect(screen.getByLabelText('PADDLE #')).toBeDefined();
    expect(screen.getByLabelText('PLEDGE AMOUNT ($)')).toBeDefined();
    expect(screen.getByText('Record & Broadcast to Stage')).toBeDefined();
  });

  it('records bid and broadcasts event when form submitted', () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    render(<AuctionSpotterConsoleModal isOpen={true} onClose={vi.fn()} eventId="ev-1" />);

    const paddleInput = screen.getByLabelText('PADDLE #');
    const amountInput = screen.getByLabelText('PLEDGE AMOUNT ($)');
    const submitBtn = screen.getByText('Record & Broadcast to Stage');

    fireEvent.change(paddleInput, { target: { value: '142' } });
    fireEvent.change(amountInput, { target: { value: '5000' } });
    fireEvent.click(submitBtn);

    expect(dispatchSpy).toHaveBeenCalled();
    expect(screen.getByText(/Recorded: Paddle #142 for \$5,000/)).toBeDefined();
    expect(screen.getByText('#142')).toBeDefined();
  });

  it('does not render when isOpen is false', () => {
    render(<AuctionSpotterConsoleModal isOpen={false} onClose={vi.fn()} eventId="ev-1" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
