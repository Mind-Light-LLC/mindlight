import { describe, expect, it } from 'vitest';
import {
  buildTicketFeeBreakdown,
  groupTicketSeatsIntoOrders,
  normalizeTicketSeat,
} from './ticketing';

describe('ticketing normalization', () => {
  it('maps legacy ticket rows into canonical ticket seats', () => {
    const normalized = normalizeTicketSeat({
      id: 'ticket-1',
      event_id: 'event-1',
      nonprofit_id: 'np-1',
      buyer_id: 'buyer-1',
      total_amount: '48.00',
      unit_price: '48.00',
      status: 'checked_in',
      buyer_name: 'Jordan Buyer',
      buyer_email: 'jordan@example.com',
      ticket_code: 'MLF-ABC123',
      checked_in_at: '2026-03-31T12:00:00.000Z',
    });

    expect(normalized.totalCharged).toBe(48);
    expect(normalized.paymentStatus).toBe('completed');
    expect(normalized.checkInStatus).toBe('checked_in');
    expect(normalized.attendeeName).toBe('Jordan Buyer');
    expect(normalized.attendeeEmail).toBe('jordan@example.com');
  });

  it('groups seats under an explicit order and preserves fee math', () => {
    const orders = groupTicketSeatsIntoOrders(
      [
        {
          id: 'ticket-1',
          order_id: 'order-1',
          event_id: 'event-1',
          nonprofit_id: 'np-1',
          total_charged: 50,
          unit_price: 50,
          payment_status: 'completed',
          attendee_email: 'buyer@example.com',
          seat_index: 1,
          ticket_code: 'MLF-1',
        },
        {
          id: 'ticket-2',
          order_id: 'order-1',
          event_id: 'event-1',
          nonprofit_id: 'np-1',
          total_charged: 50,
          unit_price: 50,
          payment_status: 'completed',
          attendee_email: 'buyer@example.com',
          seat_index: 2,
          ticket_code: 'MLF-2',
        },
      ],
      [
        {
          id: 'order-1',
          event_id: 'event-1',
          nonprofit_id: 'np-1',
          buyer_id: 'buyer-1',
          buyer_email: 'buyer@example.com',
          quantity: 2,
          gross_amount: 100,
          unit_price: 50,
          platform_fee_amount: 2.5,
          stripe_fee_amount: 3.2,
          seller_payout_amount: 94.3,
          payment_status: 'completed',
        },
      ],
    );

    expect(orders).toHaveLength(1);
    expect(orders[0].tickets).toHaveLength(2);
    expect(orders[0].feeBreakdown.platformFeeAmount).toBe(2.5);
    expect(orders[0].feeBreakdown.stripeFeeAmount).toBe(3.2);
    expect(orders[0].sellerPayoutAmount).toBe(94.3);
  });

  it('builds buyer-facing fee breakdowns with seller absorbed fees', () => {
    const breakdown = buildTicketFeeBreakdown({
      quantity: 3,
      unitPrice: 40,
      grossAmount: 120,
      platformFeeAmount: 3,
      stripeFeeAmount: 3.78,
      sellerPayoutAmount: 113.22,
    });

    expect(breakdown.buyerPaysAmount).toBe(120);
    expect(breakdown.sellerAbsorbedFeesAmount).toBe(6.78);
    expect(breakdown.sellerPayoutAmount).toBe(113.22);
  });
});
