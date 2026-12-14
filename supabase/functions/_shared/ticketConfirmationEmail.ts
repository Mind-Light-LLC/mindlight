/**
 * Post-purchase ticket email. Renders + sends via the `send-email` edge function
 * (single source of truth: _shared/emails/TicketConfirmationEmail). This file no
 * longer builds HTML or calls Resend directly; it just resolves URLs and posts
 * `{ template, props }` with the service-role bearer. Parking copy comes from
 * event_metadata.feature_data.
 */

import { buildServiceAuthHeaders, getSupabaseAdminKey } from './supabaseSecretKey.ts';

function getPublicAppOrigin() {
  return (
    Deno.env.get('PUBLIC_APP_URL') ||
    Deno.env.get('SITE_URL') ||
    'https://mindlight.studio'
  ).replace(/\/$/, '');
}

export type ParkingPin = { lat: number; lng: number };

export function extractParkingFromEventMetadata(eventMetadata: unknown) {
  const em = eventMetadata as { feature_data?: Record<string, unknown> } | null;
  const fd = em?.feature_data;
  if (!fd) {
    return { text: '', pin: null as ParkingPin | null };
  }
  const text = typeof fd.parking === 'string' ? fd.parking : '';
  const pin = fd.parking_pin;
  if (
    pin &&
    typeof pin === 'object' &&
    typeof (pin as ParkingPin).lat === 'number' &&
    typeof (pin as ParkingPin).lng === 'number'
  ) {
    return { text, pin: { lat: (pin as ParkingPin).lat, lng: (pin as ParkingPin).lng } };
  }
  return { text, pin: null as ParkingPin | null };
}

export async function sendTicketPurchaseConfirmationEmail(opts: {
  to: string;
  eventTitle: string;
  eventId: string;
  orderId: string;
  seatCount: number;
  parkingText: string;
  parkingPin: ParkingPin | null;
}) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = getSupabaseAdminKey();
  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      '[ticket-email] SUPABASE_URL or admin key not set; skipping ticket confirmation email',
    );
    return;
  }

  const origin = getPublicAppOrigin();
  const ticketsUrl = `${origin}/tickets/${opts.orderId}`;
  const eventUrl = `${origin}/event/${opts.eventId}`;
  const mapsUrl = opts.parkingPin
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${opts.parkingPin.lat},${opts.parkingPin.lng}`,
      )}`
    : undefined;

  try {
    // ticket-confirmation is on the send-email warm-From allowlist, but this
    // caller carries neither the organizing nonprofit's name nor its public
    // contact email in scope (opts is event-scoped), so send-email falls back to
    // the brand From + default Reply-To. Threading org name / reply-to here is a
    // later slice once the event->organizer contact is resolved upstream.
    const res = await fetch(`${supabaseUrl}/functions/v1/send-email`, {
      method: 'POST',
      headers: {
        ...buildServiceAuthHeaders(serviceRoleKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: opts.to,
        template: 'ticket-confirmation',
        props: {
          eventTitle: opts.eventTitle,
          ticketsUrl,
          eventUrl,
          seatCount: opts.seatCount,
          parkingText: opts.parkingText || undefined,
          mapsUrl,
        },
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error('[ticket-email] send-email failed:', res.status, body);
    } else {
      // Operational edge log, not debug output.
      console.log(
        // pre-commit-guard-allow
        `[ticket-email] Sent ticket confirmation to ${opts.to} for order ${opts.orderId}`,
      );
    }
  } catch (error) {
    console.error('[ticket-email] send-email request error:', error);
  }
}
