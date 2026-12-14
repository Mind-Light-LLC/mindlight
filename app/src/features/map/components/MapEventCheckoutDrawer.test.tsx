import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MapEventCheckoutDrawer } from './MapEventCheckoutDrawer';
import { eventsApi } from '@/api';

vi.mock('@/api', () => ({
  eventsApi: {
    getWithNonprofit: vi.fn(),
    listTicketTypes: vi.fn(),
    rsvpAsGuest: vi.fn(),
  },
}));

describe('MapEventCheckoutDrawer', () => {
  const mockEvent = {
    id: 'ev-123',
    title: 'Autumn Benefit Gala 2026',
    description: 'An evening celebrating community achievements.',
    event_date: '2026-10-18T18:30:00Z',
    location: 'Grand Ballroom, Los Angeles, CA',
    event_type: 'paid',
    nonprofits: {
      id: 'np-999',
      name: 'Hope Wildlife Rescue',
      logo_url: 'https://example.com/logo.png',
      verification_status: 'verified',
    },
  };

  const mockTiers = [
    { id: 'tier-1', name: 'General Admission', price: 75, description: 'Single seat' },
    { id: 'tier-2', name: 'VIP Patron', price: 250, description: 'VIP reception access' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(eventsApi.getWithNonprofit).mockResolvedValue({
      data: mockEvent,
      error: null,
    } as unknown as Awaited<ReturnType<typeof eventsApi.getWithNonprofit>>);
    vi.mocked(eventsApi.listTicketTypes).mockResolvedValue({
      data: mockTiers,
      error: null,
    } as unknown as Awaited<ReturnType<typeof eventsApi.listTicketTypes>>);
  });

  it('renders event details and admission tiers cleanly', async () => {
    const onClose = vi.fn();
    render(<MapEventCheckoutDrawer eventId="ev-123" onClose={onClose} />);

    expect(screen.getAllByText(/loading event/i)[0]).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Autumn Benefit Gala 2026')).toBeInTheDocument();
    });

    expect(screen.getByText('Hope Wildlife Rescue')).toBeInTheDocument();
    expect(screen.getByText('General Admission')).toBeInTheDocument();
    expect(screen.getByText('VIP Patron')).toBeInTheDocument();
  });

  it('calculates total with processing fee toggle', async () => {
    const onClose = vi.fn();
    render(<MapEventCheckoutDrawer eventId="ev-123" onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByText('Autumn Benefit Gala 2026')).toBeInTheDocument();
    });

    // Default tier is tier-1 ($75), quantity 1.
    // Fee = 75 * 0.029 + 0.3 = 2.175 + 0.3 = $2.48. Total = $77.48.
    expect(screen.getByText('$77.48')).toBeInTheDocument();

    // Toggle off the fee checkbox
    const feeCheckbox = screen.getByRole('checkbox');
    fireEvent.click(feeCheckbox);

    // Total should now be pure subtotal ($75.00)
    expect(screen.getByText('$75.00')).toBeInTheDocument();
  });

  it('updates total when selecting different ticket tier', async () => {
    const onClose = vi.fn();
    render(<MapEventCheckoutDrawer eventId="ev-123" onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByText('VIP Patron')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('VIP Patron'));

    // VIP Patron is $250. Fee = 250 * 0.029 + 0.3 = 7.25 + 0.3 = $7.55. Total = $257.55.
    expect(screen.getByText('$257.55')).toBeInTheDocument();
  });

  it('closes when close button is clicked', async () => {
    const onClose = vi.fn();
    render(<MapEventCheckoutDrawer eventId="ev-123" onClose={onClose} />);

    const closeBtn = screen.getByRole('button', { name: /close event drawer/i });
    fireEvent.click(closeBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles free RSVP submission and shows confirmation card', async () => {
    const freeEvent = {
      ...mockEvent,
      event_type: 'free',
    };
    vi.mocked(eventsApi.getWithNonprofit).mockResolvedValue({
      data: freeEvent,
      error: null,
    } as unknown as Awaited<ReturnType<typeof eventsApi.getWithNonprofit>>);
    vi.mocked(eventsApi.listTicketTypes).mockResolvedValue({
      data: [{ id: 'tier-free', name: 'Free RSVP', price: 0 }],
      error: null,
    } as unknown as Awaited<ReturnType<typeof eventsApi.listTicketTypes>>);
    vi.mocked(eventsApi.rsvpAsGuest).mockResolvedValue({
      data: 'rsvp-1',
      error: null,
    } as unknown as Awaited<ReturnType<typeof eventsApi.rsvpAsGuest>>);

    const onClose = vi.fn();
    render(<MapEventCheckoutDrawer eventId="ev-123" onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByText('Confirm Free RSVP')).toBeInTheDocument();
    });

    const emailInput = screen.getByPlaceholderText(/email address/i);
    fireEvent.change(emailInput, { target: { value: 'donor@example.com' } });

    fireEvent.click(screen.getByText('Confirm Free RSVP'));

    await waitFor(() => {
      expect(eventsApi.rsvpAsGuest).toHaveBeenCalledWith('ev-123', {
        email: 'donor@example.com',
        name: undefined,
      });
      expect(screen.getByText('RSVP Confirmed!')).toBeInTheDocument();
    });
  });
});
