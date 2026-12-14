import {
  EventTicketOrder,
  EventTicketSeat,
  TicketCheckInStatus,
  TicketFeeBreakdown,
  TicketPaymentStatus,
  TicketWalletStatus,
} from '@/types/ticketing';

const LEGACY_STATUS_MAP: Record<string, TicketPaymentStatus> = {
  confirmed: 'completed',
  checked_in: 'completed',
  refunded: 'refunded',
  cancelled: 'cancelled',
  failed: 'failed',
  processing: 'processing',
  pending: 'pending',
  completed: 'completed',
};

const parseMoney = (value: unknown, fallback = 0): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
};

const asNullableString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const mapLegacyTicketPaymentStatus = (status?: unknown): TicketPaymentStatus => {
  const normalized = typeof status === 'string' ? status.toLowerCase() : '';
  return LEGACY_STATUS_MAP[normalized] || 'pending';
};

export const mapLegacyCheckInStatus = (
  checkInStatus?: unknown,
  legacyStatus?: unknown,
  checkedInAt?: unknown,
): TicketCheckInStatus => {
  const normalized = typeof checkInStatus === 'string' ? checkInStatus.toLowerCase() : '';
  if (normalized === 'checked_in') return 'checked_in';
  if (normalized === 'no_show') return 'no_show';
  if (typeof checkedInAt === 'string' && checkedInAt.length > 0) return 'checked_in';
  if (typeof legacyStatus === 'string' && legacyStatus.toLowerCase() === 'checked_in') {
    return 'checked_in';
  }
  return 'not_checked_in';
};

export const buildTicketFeeBreakdown = ({
  currency = 'usd',
  quantity = 1,
  unitPrice = 0,
  grossAmount = 0,
  platformFeeAmount = 0,
  stripeFeeAmount = 0,
  sellerPayoutAmount = 0,
  platformFeePercent = 0.025,
}: Partial<TicketFeeBreakdown>): TicketFeeBreakdown => {
  const safeQuantity = Math.max(1, quantity || 1);
  const safeUnitPrice = unitPrice || (grossAmount > 0 ? grossAmount / safeQuantity : 0);

  return {
    currency,
    quantity: safeQuantity,
    unitPrice: safeUnitPrice,
    grossAmount,
    platformFeeAmount,
    stripeFeeAmount,
    sellerPayoutAmount,
    buyerPaysAmount: grossAmount,
    sellerAbsorbedFeesAmount: Number((platformFeeAmount + stripeFeeAmount).toFixed(2)),
    platformFeePercent,
  };
};

export const normalizeTicketSeat = (raw: Record<string, any>): EventTicketSeat => {
  const paymentStatus = mapLegacyTicketPaymentStatus(raw.payment_status || raw.status);
  const seatIndex = Number(raw.seat_index || 1);
  const totalCharged = parseMoney(raw.total_charged ?? raw.total_amount ?? raw.subtotal, 0);
  const walletPassUrl = asNullableString(raw.wallet_pass_url || raw.apple_wallet_pass_url);
  const walletStatus = (asNullableString(raw.wallet_status) ||
    (walletPassUrl ? 'ready' : 'pending')) as TicketWalletStatus;
  const ticketCode = asNullableString(raw.ticket_code) || `MLF-${raw.id || 'PENDING'}`;

  return {
    id: raw.id,
    orderId: raw.order_id || null,
    eventId: raw.event_id,
    nonprofitId: raw.nonprofit_id,
    buyerId: raw.buyer_id || null,
    seatIndex: Number.isFinite(seatIndex) && seatIndex > 0 ? seatIndex : 1,
    quantity: Math.max(1, Number(raw.quantity || 1)),
    unitPrice: parseMoney(raw.unit_price ?? raw.price, 0),
    totalCharged,
    attendeeName: asNullableString(raw.attendee_name ?? raw.buyer_name),
    attendeeEmail: asNullableString(raw.attendee_email ?? raw.buyer_email),
    paymentStatus,
    checkInStatus: mapLegacyCheckInStatus(raw.check_in_status, raw.status, raw.checked_in_at),
    checkedInAt: asNullableString(raw.checked_in_at),
    checkedInBy: asNullableString(raw.checked_in_by),
    stripePaymentIntentId: asNullableString(raw.stripe_payment_intent_id),
    stripeCheckoutSessionId: asNullableString(raw.stripe_checkout_session_id),
    ticketCode,
    walletPassUrl,
    walletStatus,
    qrValue:
      asNullableString(raw.qr_value) ||
      JSON.stringify({
        kind: 'mindlight_event_ticket',
        ticketCode,
        eventId: raw.event_id,
        orderId: raw.order_id || null,
        seatIndex: Number.isFinite(seatIndex) && seatIndex > 0 ? seatIndex : 1,
      }),
    createdAt: asNullableString(raw.created_at),
    event: raw.nonprofit_events || raw.event || null,
    raw,
  };
};

export const normalizeTicketOrder = (
  raw: Record<string, any>,
  tickets: EventTicketSeat[] = [],
): EventTicketOrder => {
  const quantity = Math.max(1, Number(raw.quantity || raw.ticket_count || tickets.length || 1));
  const grossAmount = parseMoney(raw.gross_amount ?? raw.total_charged ?? raw.total_amount, 0);
  const unitPrice = parseMoney(raw.unit_price, grossAmount > 0 ? grossAmount / quantity : 0);
  const platformFeeAmount = parseMoney(
    raw.platform_fee_amount ?? raw.platform_fee ?? raw.application_fee_amount,
    0,
  );
  const stripeFeeAmount = parseMoney(raw.stripe_fee_amount ?? raw.stripe_fee, 0);
  const sellerPayoutAmount = parseMoney(
    raw.seller_payout_amount ?? raw.nonprofit_payout,
    Math.max(0, grossAmount - platformFeeAmount - stripeFeeAmount),
  );

  return {
    id: raw.id,
    eventId: raw.event_id,
    nonprofitId: raw.nonprofit_id,
    buyerId: raw.buyer_id || null,
    buyerEmail: asNullableString(raw.buyer_email),
    buyerName: asNullableString(raw.buyer_name),
    quantity,
    currency: asNullableString(raw.currency) || 'usd',
    unitPrice,
    grossAmount,
    platformFeeAmount,
    stripeFeeAmount,
    sellerPayoutAmount,
    paymentStatus: mapLegacyTicketPaymentStatus(raw.payment_status || raw.status),
    refundStatus: asNullableString(raw.refund_status),
    stripeCheckoutSessionId: asNullableString(raw.stripe_checkout_session_id),
    stripePaymentIntentId: asNullableString(raw.stripe_payment_intent_id),
    createdAt: asNullableString(raw.created_at),
    updatedAt: asNullableString(raw.updated_at),
    event: raw.nonprofit_events || raw.event || null,
    tickets,
    feeBreakdown: buildTicketFeeBreakdown({
      currency: asNullableString(raw.currency) || 'usd',
      quantity,
      unitPrice,
      grossAmount,
      platformFeeAmount,
      stripeFeeAmount,
      sellerPayoutAmount,
      platformFeePercent: parseMoney(raw.platform_fee_percent, 0.025),
    }),
    raw,
  };
};

export const groupTicketSeatsIntoOrders = (
  rawSeats: Record<string, any>[],
  rawOrders: Record<string, any>[] = [],
): EventTicketOrder[] => {
  const normalizedSeats = rawSeats.map(normalizeTicketSeat);
  const seatsByOrder = new Map<string, EventTicketSeat[]>();

  normalizedSeats.forEach((seat) => {
    const orderKey = seat.orderId || seat.stripePaymentIntentId || seat.id;
    const existing = seatsByOrder.get(orderKey) || [];
    existing.push(seat);
    seatsByOrder.set(orderKey, existing);
  });

  const explicitOrders = rawOrders.map((order) => {
    const orderKey = order.id || order.stripe_payment_intent_id;
    const tickets = (seatsByOrder.get(orderKey) || []).sort((a, b) => a.seatIndex - b.seatIndex);
    seatsByOrder.delete(orderKey);
    return normalizeTicketOrder(order, tickets);
  });

  const derivedOrders = [...seatsByOrder.entries()].map(([orderKey, tickets]) => {
    const first = tickets[0];
    return normalizeTicketOrder(
      {
        id: orderKey,
        event_id: first.eventId,
        nonprofit_id: first.nonprofitId,
        buyer_id: first.buyerId,
        buyer_email: first.attendeeEmail,
        buyer_name: first.attendeeName,
        quantity: tickets.length,
        unit_price: first.unitPrice,
        gross_amount: tickets.reduce((sum, ticket) => sum + ticket.totalCharged, 0),
        payment_status: first.paymentStatus,
        stripe_payment_intent_id: first.stripePaymentIntentId,
        stripe_checkout_session_id: first.stripeCheckoutSessionId,
        created_at: first.createdAt,
        updated_at: first.createdAt,
        event: first.event,
      },
      tickets.sort((a, b) => a.seatIndex - b.seatIndex),
    );
  });

  return [...explicitOrders, ...derivedOrders].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
  );
};
