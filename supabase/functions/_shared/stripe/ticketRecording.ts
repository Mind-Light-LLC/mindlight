// Records paid-event ticket orders + per-seat tickets (QR values, wallet
// status, purchase confirmation email). Extracted verbatim from stripe-api.
import {
  extractParkingFromEventMetadata,
  sendTicketPurchaseConfirmationEmail,
} from '../ticketConfirmationEmail.ts';
import {
  TICKET_PLATFORM_FEE_PERCENT,
  asPositiveInteger,
  buildTicketFeeAmounts,
  buildTicketQrValue,
  centsToDollars,
} from './paymentHelpers.ts';

async function upsertTicketQrValues({ supabase, orderId }: { supabase: any; orderId: string }) {
  const walletBaseUrl = Deno.env.get('APPLE_WALLET_PASS_BASE_URL');
  const { data: tickets, error } = await supabase
    .from('event_tickets')
    .select('id, event_id, order_id, seat_index, ticket_code, qr_value')
    .eq('order_id', orderId);

  if (error || !tickets?.length) return;

  await Promise.all(
    tickets.map((ticket: any) => {
      const qrValue = buildTicketQrValue({
        ticketCode: ticket.ticket_code,
        eventId: ticket.event_id,
        orderId: ticket.order_id || null,
        seatIndex: asPositiveInteger(ticket.seat_index, 1),
      });
      const walletPassUrl = walletBaseUrl
        ? `${walletBaseUrl.replace(/\/$/, '')}/${ticket.order_id || orderId}/${asPositiveInteger(ticket.seat_index, 1)}?ticket=${encodeURIComponent(ticket.ticket_code)}`
        : null;

      return supabase
        .from('event_tickets')
        .update({
          qr_value: qrValue,
          wallet_pass_url: walletPassUrl,
          wallet_status: walletPassUrl ? 'ready' : 'unavailable',
        })
        .eq('id', ticket.id);
    }),
  );
}

export async function recordTicketPayment({
  supabase,
  nonprofitId,
  eventId,
  amountInCents,
  paymentIntentId,
  checkoutSessionId,
  stripeChargeId,
  buyerProfileId,
  buyerEmail,
  buyerName,
  attendeeEmail,
  attendeeName,
  quantity,
  unitPrice,
  actualStripeFeeInCents,
  paymentStatus = 'completed',
  refundStatus = null,
  metadata = {},
}: {
  supabase: any;
  nonprofitId: string;
  eventId: string;
  amountInCents: number;
  paymentIntentId?: string | null;
  checkoutSessionId?: string | null;
  stripeChargeId?: string | null;
  buyerProfileId?: string | null;
  buyerEmail?: string | null;
  buyerName?: string | null;
  attendeeEmail?: string | null;
  attendeeName?: string | null;
  quantity: number;
  unitPrice: number;
  actualStripeFeeInCents?: number | null;
  paymentStatus?: string;
  refundStatus?: string | null;
  metadata?: Record<string, any>;
}) {
  const qty = asPositiveInteger(quantity, 1);
  const email = attendeeEmail || buyerEmail || null;
  if (!email) {
    throw new Error(`Ticket payment ${paymentIntentId || 'unknown'} missing attendee email`);
  }

  const feeBreakdown = buildTicketFeeAmounts(amountInCents);
  const grossAmount = centsToDollars(feeBreakdown.grossAmountCents);
  const platformFeeAmount = centsToDollars(feeBreakdown.platformFeeCents);
  const stripeFeeAmount = centsToDollars(
    actualStripeFeeInCents ?? feeBreakdown.estimatedStripeFeeCents,
  );
  const sellerPayoutAmount = Number(
    Math.max(0, grossAmount - platformFeeAmount - stripeFeeAmount).toFixed(2),
  );
  const safeUnitPrice = Number((unitPrice || grossAmount / qty).toFixed(2));

  let existingOrder = null;
  if (paymentIntentId) {
    const { data } = await supabase
      .from('event_ticket_orders')
      .select('id')
      .eq('stripe_payment_intent_id', paymentIntentId)
      .maybeSingle();
    existingOrder = data;
  }
  if (!existingOrder && checkoutSessionId) {
    const { data } = await supabase
      .from('event_ticket_orders')
      .select('id')
      .eq('stripe_checkout_session_id', checkoutSessionId)
      .maybeSingle();
    existingOrder = data;
  }

  const orderExistedBeforeMutation = Boolean(existingOrder);

  const orderPayload = {
    event_id: eventId,
    nonprofit_id: nonprofitId,
    buyer_id: buyerProfileId || null,
    buyer_email: buyerEmail || email,
    buyer_name: buyerName || attendeeName || null,
    quantity: qty,
    currency: 'usd',
    unit_price: safeUnitPrice,
    gross_amount: grossAmount,
    platform_fee_percent: TICKET_PLATFORM_FEE_PERCENT,
    platform_fee_amount: platformFeeAmount,
    stripe_fee_amount: stripeFeeAmount,
    seller_payout_amount: sellerPayoutAmount,
    payment_status: paymentStatus,
    refund_status: refundStatus,
    stripe_checkout_session_id: checkoutSessionId || null,
    stripe_payment_intent_id: paymentIntentId || null,
    stripe_charge_id: stripeChargeId || null,
    metadata,
  };

  let orderId = existingOrder?.id;
  if (orderId) {
    const { error } = await supabase
      .from('event_ticket_orders')
      .update(orderPayload)
      .eq('id', orderId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from('event_ticket_orders')
      .insert(orderPayload)
      .select('id')
      .single();

    if (error) throw error;
    orderId = data.id;
  }

  const { data: existingTickets, error: existingTicketsError } = await supabase
    .from('event_tickets')
    .select('id, seat_index')
    .eq('order_id', orderId);

  if (existingTicketsError) throw existingTicketsError;

  const existingSeatIndexes = new Set(
    (existingTickets || []).map((ticket: any) => asPositiveInteger(ticket.seat_index, 1)),
  );
  const missingSeats = Array.from({ length: qty }, (_, index) => index + 1).filter(
    (seatIndex) => !existingSeatIndexes.has(seatIndex),
  );

  if (missingSeats.length > 0) {
    const { error } = await supabase.from('event_tickets').insert(
      missingSeats.map((seatIndex) => ({
        order_id: orderId,
        event_id: eventId,
        buyer_id: buyerProfileId || null,
        nonprofit_id: nonprofitId,
        quantity: 1,
        unit_price: safeUnitPrice,
        total_charged: safeUnitPrice,
        stripe_payment_intent_id: paymentIntentId || null,
        stripe_checkout_session_id: checkoutSessionId || null,
        payment_status: paymentStatus,
        attendee_name: attendeeName || buyerName || null,
        attendee_email: email,
        seat_index: seatIndex,
        check_in_status: 'not_checked_in',
        wallet_status: 'pending',
      })),
    );

    if (error?.code !== '23505' && error) throw error;
  }

  const { error: ticketUpdateError } = await supabase
    .from('event_tickets')
    .update({
      buyer_id: buyerProfileId || null,
      quantity: 1,
      unit_price: safeUnitPrice,
      total_charged: safeUnitPrice,
      stripe_payment_intent_id: paymentIntentId || null,
      stripe_checkout_session_id: checkoutSessionId || null,
      payment_status: paymentStatus,
      attendee_name: attendeeName || buyerName || null,
      attendee_email: email,
      wallet_status: 'pending',
    })
    .eq('order_id', orderId);

  if (ticketUpdateError) throw ticketUpdateError;

  await upsertTicketQrValues({ supabase, orderId });

  const notifyEmail = buyerEmail || email;
  if (paymentStatus === 'completed' && notifyEmail && !orderExistedBeforeMutation && orderId) {
    const { data: eventRow } = await supabase
      .from('nonprofit_events')
      .select('title, event_metadata')
      .eq('id', eventId)
      .maybeSingle();
    if (eventRow?.title) {
      const { text: parkingText, pin: parkingPin } = extractParkingFromEventMetadata(
        eventRow.event_metadata,
      );
      await sendTicketPurchaseConfirmationEmail({
        to: notifyEmail,
        eventTitle: eventRow.title,
        eventId,
        orderId,
        seatCount: qty,
        parkingText,
        parkingPin,
      });
    }
  }

  return { duplicate: Boolean(existingOrder), orderId };
}
