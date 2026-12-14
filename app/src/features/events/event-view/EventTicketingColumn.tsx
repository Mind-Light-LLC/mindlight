import React from 'react';
import { CheckCircle2, Ticket } from 'lucide-react';
import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';
import {
  TicketButton,
  TicketMetric,
  TicketPanel,
  StatusPill,
  formatCurrency,
  ticketingTheme,
} from '@features/tickets';

interface EventTicketingColumnProps {
  event: any;
  user: any;
  ticketPrice: number;
  committedAttendees: number;
  quantity: number;
  setQuantity: (value: number) => void;
  quantityOptions: number[];
  grossAmount: number;
  estimatedPlatformFee: number;
  estimatedStripeFee: number;
  estimatedSellerPayout: number;
  submitting: boolean;
  rsvped: boolean;
  donationTiers: any[];
  selectedTier: any;
  setSelectedTier: (tier: any) => void;
  handlePurchase: () => void;
  handleRsvp: () => void;
  /**
   * The no-account RSVP form, rendered in place of the button once a
   * signed-out visitor taps it. Passed in rather than built here so this column
   * stays presentational and the submit handler lives with the rest of the
   * page's data logic.
   */
  guestRsvpSlot?: React.ReactNode;
  /**
   * The admission tier list, when the event defines tiers. Passed in so this
   * column stays presentational and the selection state lives with the page.
   */
  ticketTypeSlot?: React.ReactNode;
  /** The no-account buyer form, shown in place of the buy button. */
  guestCheckoutSlot?: React.ReactNode;
}

const EventTicketingColumn = ({
  event,
  user,
  ticketPrice,
  committedAttendees,
  quantity,
  setQuantity,
  quantityOptions,
  grossAmount,
  estimatedPlatformFee,
  estimatedStripeFee,
  estimatedSellerPayout,
  submitting,
  rsvped,
  donationTiers,
  selectedTier,
  setSelectedTier,
  handlePurchase,
  handleRsvp,
  guestRsvpSlot = null,
  ticketTypeSlot = null,
  guestCheckoutSlot = null,
}: EventTicketingColumnProps) => {
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <TicketPanel>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.8rem',
            marginBottom: '1rem',
          }}
        >
          <TicketMetric label="Event Type" value={event.event_type === 'paid' ? 'Paid' : 'Open'} />
          <TicketMetric
            label="Entry"
            value={event.event_type === 'paid' ? formatCurrency(ticketPrice) : 'Free'}
          />
          <TicketMetric label="Attendees" value={committedAttendees} />
        </div>

        {event.event_type === 'paid' ? (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {/* Pick WHAT before HOW MANY: the tier sets the price the quantity
                then multiplies, so choosing quantity first is choosing against
                an amount that is about to change. */}
            {ticketTypeSlot ? (
              <div>
                <div
                  style={{
                    color: ticketingTheme.gold,
                    fontSize: '0.74rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                    marginBottom: '0.55rem',
                  }}
                >
                  Choose your ticket
                </div>
                {ticketTypeSlot}
              </div>
            ) : null}

            <div>
              <div
                style={{
                  color: ticketingTheme.gold,
                  fontSize: '0.74rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                  marginBottom: '0.55rem',
                }}
              >
                Choose quantity
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                {quantityOptions.map((value) => (
                  <button
                    key={value}
                    onClick={() => setQuantity(value)}
                    style={{
                      minWidth: '52px',
                      padding: '0.8rem 0.95rem',
                      borderRadius: '16px',
                      border:
                        quantity === value
                          ? `1px solid ${ticketingTheme.gold}`
                          : `1px solid ${ticketingTheme.borderSoft}`,
                      background: quantity === value ? T.goldSoft : T.borderSubtle,
                      color: ticketingTheme.text,
                      cursor: 'pointer',
                      fontWeight: 700,
                    }}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                borderRadius: '22px',
                border: `1px solid ${ticketingTheme.borderSoft}`,
                background: T.borderSubtle,
                padding: '1rem',
                display: 'grid',
                gap: '0.75rem',
              }}
            >
              <div
                style={{
                  color: ticketingTheme.gold,
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                  fontSize: '0.72rem',
                }}
              >
                Seller payout math
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: '0.55rem',
                  color: ticketingTheme.muted,
                }}
              >
                <span>Buyer pays listed ticket price</span>
                <span>{formatCurrency(grossAmount)}</span>
                <span>Mind Light ticketing fee (2.5%)</span>
                <span>{formatCurrency(estimatedPlatformFee)}</span>
                <span>Estimated Stripe processing</span>
                <span>{formatCurrency(estimatedStripeFee)}</span>
                <span style={{ color: ticketingTheme.text, fontWeight: 700 }}>
                  Estimated nonprofit payout
                </span>
                <span style={{ color: ticketingTheme.success, fontWeight: 800 }}>
                  {formatCurrency(estimatedSellerPayout)}
                </span>
              </div>
              <div style={{ color: ticketingTheme.muted, lineHeight: 1.6, fontSize: '0.92rem' }}>
                Buyers pay exactly the face value shown here. Donations stay at 0% platform fee.
                Paid event tickets recover Stripe processing plus Mind Light’s 2.5% ticketing fee
                from the seller payout only.
              </div>
            </div>

            {guestCheckoutSlot ? (
              guestCheckoutSlot
            ) : (
              <>
                <TicketButton onClick={handlePurchase} disabled={submitting}>
                  <Ticket size={16} />
                  {/* No longer "Sign in to purchase": a signed-out visitor gets
                      the guest form, so the button promises what it does. */}
                  Continue to secure checkout
                </TicketButton>

                <div style={{ color: ticketingTheme.muted, fontSize: '0.9rem', lineHeight: 1.6 }}>
                  {user
                    ? 'Every seat is issued as its own QR ticket in your wallet.'
                    : 'No account needed. Every seat is issued as its own QR ticket, sent to the email you give us.'}
                </div>
              </>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {event.event_type === 'donation_suggested' && donationTiers.length > 0 ? (
              <div>
                <div
                  style={{
                    color: ticketingTheme.gold,
                    fontSize: '0.74rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                    marginBottom: '0.55rem',
                  }}
                >
                  Suggested contribution
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  {donationTiers.map((tier) => (
                    <button
                      key={tier.amount}
                      onClick={() =>
                        setSelectedTier(selectedTier?.amount === tier.amount ? null : tier)
                      }
                      style={{
                        padding: '0.8rem 1rem',
                        borderRadius: '16px',
                        border:
                          selectedTier?.amount === tier.amount
                            ? `1px solid ${ticketingTheme.gold}`
                            : `1px solid ${ticketingTheme.borderSoft}`,
                        background:
                          selectedTier?.amount === tier.amount ? T.goldSoft : T.borderSubtle,
                        color: ticketingTheme.text,
                        cursor: 'pointer',
                        fontWeight: 700,
                      }}
                    >
                      {formatCurrency(tier.amount)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {guestRsvpSlot ? (
              guestRsvpSlot
            ) : (
              <TicketButton onClick={handleRsvp} disabled={submitting || rsvped}>
                <CheckCircle2 size={16} />
                {/* No longer "Sign in to RSVP": a signed-out visitor now gets
                    the guest form, so the button promises what it does. */}
                {rsvped ? 'RSVP confirmed' : 'Reserve your spot'}
              </TicketButton>
            )}
          </div>
        )}
      </TicketPanel>

      <TicketPanel>
        <div style={{ display: 'grid', gap: '0.8rem' }}>
          <div style={{ fontSize: '1rem', fontWeight: 800 }}>Why this flow is stable</div>
          <div style={{ color: ticketingTheme.muted, lineHeight: 1.7 }}>
            This event experience is built around one clean ticketing model: account-required
            checkout, one seat per QR code, in-app wallet retrieval, and host-side scan validation
            at the event itself.
          </div>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <StatusPill tone="success">Per-seat QR tickets</StatusPill>
            <StatusPill tone="gold">Buyer wallet retrieval</StatusPill>
            <StatusPill tone="default">Host scan validation</StatusPill>
          </div>
        </div>
      </TicketPanel>
    </div>
  );
};

export default EventTicketingColumn;
