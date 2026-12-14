// Amount + fee helpers shared by the Stripe payment recorders and the
// stripe-api checkout actions. Extracted verbatim from stripe-api/index.ts.

export function amountInDollars(amountInCents: number | null | undefined) {
  return Number(((amountInCents || 0) / 100).toFixed(2));
}

export function asPositiveInteger(value: unknown, fallback = 1) {
  const parsed = Number.parseInt(String(value ?? fallback), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function asNumber(value: unknown, fallback = 0) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const TICKET_PLATFORM_FEE_PERCENT = 0.025;
export const ESTIMATED_STRIPE_FEE_PERCENT = 0.029;
export const ESTIMATED_STRIPE_FLAT_FEE_CENTS = 30;

export function centsToDollars(amountInCents: number) {
  return Number((amountInCents / 100).toFixed(2));
}

export function buildTicketFeeAmounts(amountInCents: number) {
  const grossAmountCents = Math.max(0, Math.round(amountInCents));
  const platformFeeCents = Math.round(grossAmountCents * TICKET_PLATFORM_FEE_PERCENT);
  const estimatedStripeFeeCents =
    Math.round(grossAmountCents * ESTIMATED_STRIPE_FEE_PERCENT) + ESTIMATED_STRIPE_FLAT_FEE_CENTS;
  const applicationFeeAmount = Math.min(
    grossAmountCents,
    Math.max(0, platformFeeCents + estimatedStripeFeeCents),
  );

  return {
    grossAmountCents,
    platformFeeCents,
    estimatedStripeFeeCents,
    applicationFeeAmount,
    sellerPayoutCents: Math.max(0, grossAmountCents - applicationFeeAmount),
  };
}

export function buildTicketQrValue({
  ticketCode,
  eventId,
  orderId,
  seatIndex,
}: {
  ticketCode: string;
  eventId: string;
  orderId: string | null;
  seatIndex: number;
}) {
  return JSON.stringify({
    kind: 'mindlight_event_ticket',
    ticketCode,
    eventId,
    orderId,
    seatIndex,
  });
}
