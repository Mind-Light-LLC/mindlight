/**
 * Parking helpers for event_metadata.feature_data (text + optional map pin).
 */

export type ParkingPin = { lat: number; lng: number; label?: string | null };

export function getEventParkingInfo(
  event: {
    event_metadata?: { feature_data?: Record<string, unknown> } | null;
  } | null,
) {
  const fd = event?.event_metadata?.feature_data as
    | {
        parking?: unknown;
        parking_pin?: unknown;
      }
    | undefined;

  const text = typeof fd?.parking === 'string' ? fd.parking : '';
  const raw = fd?.parking_pin;
  const pin =
    raw &&
    typeof raw === 'object' &&
    typeof (raw as ParkingPin).lat === 'number' &&
    typeof (raw as ParkingPin).lng === 'number'
      ? {
          lat: (raw as ParkingPin).lat,
          lng: (raw as ParkingPin).lng,
          label: (raw as ParkingPin).label,
        }
      : null;

  return { text, pin };
}

export function buildGoogleMapsSearchUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}
