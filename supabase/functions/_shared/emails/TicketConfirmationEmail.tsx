import * as React from 'react';
import { Link } from '@react-email/components';
import { BaseLayout, EmailHeading, EmailText, HighlightBox, brand } from './BaseLayout.tsx';

export interface TicketConfirmationEmailProps {
  eventTitle: string;
  ticketsUrl: string;
  eventUrl: string;
  seatCount: number;
  /** Free-text parking / arrival guidance, if the event has any. */
  parkingText?: string;
  /** Google Maps link to recommended parking, if a pin was set. */
  mapsUrl?: string;
}

const goldLink: React.CSSProperties = { color: brand.gold, fontWeight: 600 };
const parkingLabel: React.CSSProperties = {
  fontSize: '12px',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: '#8a6b00',
  fontWeight: 700,
};

export function TicketConfirmationEmail({
  eventTitle,
  ticketsUrl,
  eventUrl,
  seatCount,
  parkingText,
  mapsUrl,
}: TicketConfirmationEmailProps) {
  const hasParking = Boolean(parkingText || mapsUrl);
  return (
    <BaseLayout previewText={`Your tickets for ${eventTitle}.`}>
      <EmailText>You&rsquo;re in.</EmailText>
      <EmailHeading>{eventTitle}</EmailHeading>
      <EmailText>
        {seatCount} ticket{seatCount === 1 ? '' : 's'}. QR codes and details are in your{' '}
        <Link href={ticketsUrl} style={goldLink}>
          ticket wallet
        </Link>
        .
      </EmailText>
      {hasParking ? (
        <HighlightBox>
          <span style={parkingLabel}>Parking &amp; arrival</span>
          {parkingText ? (
            <>
              <br />
              {parkingText}
            </>
          ) : (
            <>
              <br />
              See the map link below for the lot we recommend.
            </>
          )}
          {mapsUrl ? (
            <>
              <br />
              <Link href={mapsUrl} style={goldLink}>
                Open recommended parking in Google Maps
              </Link>
            </>
          ) : null}
        </HighlightBox>
      ) : null}
      <EmailText>
        <Link href={eventUrl} style={{ color: brand.muted }}>
          View event page
        </Link>
        {' · '}
        <Link href={ticketsUrl} style={goldLink}>
          View my tickets
        </Link>
      </EmailText>
    </BaseLayout>
  );
}

TicketConfirmationEmail.PreviewProps = {
  eventTitle: 'An Evening of Light: Benefit Premiere',
  ticketsUrl: 'https://mindlight.studio/tickets/sample-order',
  eventUrl: 'https://mindlight.studio/event/sample-event',
  seatCount: 2,
  parkingText: 'Lot B on 5th St opens at 6pm. Street parking is free after 7pm.',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=34.05,-118.25',
} as TicketConfirmationEmailProps;

export default TicketConfirmationEmail;
