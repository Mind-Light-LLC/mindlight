export const TICKET_PAYMENT_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
  'refunded',
  'cancelled',
] as const;

export const TICKET_CHECK_IN_STATUSES = ['not_checked_in', 'checked_in', 'no_show'] as const;

export const TICKET_WALLET_STATUSES = ['pending', 'ready', 'unavailable'] as const;

export type TicketPaymentStatus = (typeof TICKET_PAYMENT_STATUSES)[number];
export type TicketCheckInStatus = (typeof TICKET_CHECK_IN_STATUSES)[number];
export type TicketWalletStatus = (typeof TICKET_WALLET_STATUSES)[number];

export interface TicketFeeBreakdown {
  currency: string;
  quantity: number;
  unitPrice: number;
  grossAmount: number;
  platformFeeAmount: number;
  stripeFeeAmount: number;
  sellerPayoutAmount: number;
  buyerPaysAmount: number;
  sellerAbsorbedFeesAmount: number;
  platformFeePercent: number;
}

export interface EventTicketSeat {
  id: string;
  orderId: string | null;
  eventId: string;
  nonprofitId: string;
  buyerId: string | null;
  seatIndex: number;
  quantity: number;
  unitPrice: number;
  totalCharged: number;
  attendeeName: string | null;
  attendeeEmail: string | null;
  paymentStatus: TicketPaymentStatus;
  checkInStatus: TicketCheckInStatus;
  checkedInAt: string | null;
  checkedInBy: string | null;
  stripePaymentIntentId: string | null;
  stripeCheckoutSessionId: string | null;
  ticketCode: string;
  walletPassUrl: string | null;
  walletStatus: TicketWalletStatus;
  qrValue: string;
  createdAt: string | null;
  event?: Record<string, any> | null;
  raw?: Record<string, any>;
}

export interface EventTicketOrder {
  id: string;
  eventId: string;
  nonprofitId: string;
  buyerId: string | null;
  buyerEmail: string | null;
  buyerName: string | null;
  quantity: number;
  currency: string;
  unitPrice: number;
  grossAmount: number;
  platformFeeAmount: number;
  stripeFeeAmount: number;
  sellerPayoutAmount: number;
  paymentStatus: TicketPaymentStatus;
  refundStatus: string | null;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  event?: Record<string, any> | null;
  tickets: EventTicketSeat[];
  feeBreakdown: TicketFeeBreakdown;
  raw?: Record<string, any>;
}
