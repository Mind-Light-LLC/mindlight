import React, { useEffect, useMemo, useState } from 'react';
import { Car, MapPin, Trash2, Crosshair } from 'lucide-react';
import { labelStyle } from '../constants';
import { openStreetMapStaticImageUrl } from '@lib/openStreetMapStaticUrl';
import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

type Props = {
  /** Venue coordinates from Step 1 (Google Places). */
  venueLat: number | null;
  venueLng: number | null;
  /** Parking lot / garage pin — can differ from venue entrance. */
  parkingLat: number | null;
  parkingLng: number | null;
  onParkingCoordsChange: (lat: number | null, lng: number | null) => void;
};

const DEFAULT_CENTER = { lat: 34.0522, lng: -118.2437 };

const fmt = (n: number | null | undefined) => {
  if (typeof n !== 'number' || Number.isNaN(n)) return '';
  return String(n);
};

const parse = (s: string) => {
  const t = s.trim();
  if (t === '') return null;
  const v = Number.parseFloat(t);
  return Number.isFinite(v) ? v : null;
};

/**
 * Parking location without Mapbox GL: static map preview + coordinate fields.
 * Instructions copy still lives in the text field above; this scopes the pin for emails.
 */
export const ParkingPinPicker = ({
  venueLat,
  venueLng,
  parkingLat,
  parkingLng,
  onParkingCoordsChange,
}: Props) => {
  const [latStr, setLatStr] = useState(() => fmt(parkingLat));
  const [lngStr, setLngStr] = useState(() => fmt(parkingLng));

  useEffect(() => {
    setLatStr(fmt(parkingLat));
    setLngStr(fmt(parkingLng));
  }, [parkingLat, parkingLng]);

  const commitCoords = () => {
    const la = parse(latStr);
    const ln = parse(lngStr);
    if (la == null && ln == null) onParkingCoordsChange(null, null);
    else if (la != null && ln != null) onParkingCoordsChange(la, ln);
  };

  const center = useMemo(() => {
    if (typeof parkingLat === 'number' && typeof parkingLng === 'number') {
      return { lat: parkingLat, lng: parkingLng };
    }
    if (typeof venueLat === 'number' && typeof venueLng === 'number') {
      return { lat: venueLat, lng: venueLng };
    }
    return DEFAULT_CENTER;
  }, [parkingLat, parkingLng, venueLat, venueLng]);

  const hasPin = typeof parkingLat === 'number' && typeof parkingLng === 'number';
  const previewUrl = openStreetMapStaticImageUrl(center.lat, center.lng, {
    width: 600,
    height: 200,
    zoom: 15,
  });
  const gMapsParking =
    hasPin && parkingLat != null && parkingLng != null
      ? `https://www.google.com/maps/search/?api=1&query=${parkingLat},${parkingLng}`
      : null;

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <div
        style={{
          ...labelStyle,
          marginBottom: '0.4rem',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Car size={12} color={T.gold} />
        Best parking (coordinates)
      </div>
      <p style={{ fontSize: '0.68rem', color: T.muted, margin: '0 0 0.5rem', lineHeight: 1.45 }}>
        Set the lot or garage location guests should aim for. It appears in the confirmation email
        with your written instructions.
      </p>
      <div
        style={{
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1px solid T.borderStrong',
          height: '200px',
          position: 'relative',
          background: 'var(--ml-media-placeholder)',
        }}
      >
        <img
          src={previewUrl}
          alt="Map preview"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        {typeof venueLat === 'number' && typeof venueLng === 'number' && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'var(--ml-media-overlay-light)',
              borderRadius: 8,
              padding: '0.3rem 0.5rem',
              fontSize: '0.62rem',
              fontWeight: 700,
              color: 'var(--ml-color-info)',
            }}
          >
            <MapPin size={12} />
            Venue
          </div>
        )}
        {gMapsParking && (
          <a
            href={gMapsParking}
            target="_blank"
            rel="noreferrer"
            style={{
              position: 'absolute',
              bottom: 8,
              right: 8,
              background: 'var(--ml-media-overlay-dark)',
              color: T.gold,
              fontSize: '0.6rem',
              fontWeight: 800,
              padding: '0.35rem 0.5rem',
              borderRadius: 8,
              textDecoration: 'none',
            }}
          >
            Open in Google Maps
          </a>
        )}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.5rem',
          marginTop: '0.5rem',
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.65rem' }}>
          <span style={{ color: T.muted, fontWeight: 600 }}>Parking latitude</span>
          <input
            type="text"
            inputMode="decimal"
            value={latStr}
            onChange={(e) => setLatStr(e.target.value)}
            onBlur={commitCoords}
            style={{
              borderRadius: 10,
              border: '1px solid T.borderStrong',
              padding: '0.4rem 0.5rem',
              fontSize: '0.75rem',
            }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.65rem' }}>
          <span style={{ color: T.muted, fontWeight: 600 }}>Parking longitude</span>
          <input
            type="text"
            inputMode="decimal"
            value={lngStr}
            onChange={(e) => setLngStr(e.target.value)}
            onBlur={commitCoords}
            style={{
              borderRadius: 10,
              border: '1px solid T.borderStrong',
              padding: '0.4rem 0.5rem',
              fontSize: '0.75rem',
            }}
          />
        </label>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.55rem' }}>
        {typeof venueLat === 'number' && typeof venueLng === 'number' && (
          <button
            type="button"
            onClick={() => onParkingCoordsChange(venueLat, venueLng)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '0.68rem',
              fontWeight: 700,
              color: 'var(--ml-color-info)',
              background: T.info,
              border: '1px solid ${T.info}',
              borderRadius: '10px',
              padding: '0.35rem 0.65rem',
              cursor: 'pointer',
            }}
          >
            <Crosshair size={12} /> Same as venue
          </button>
        )}
        {hasPin && (
          <button
            type="button"
            onClick={() => onParkingCoordsChange(null, null)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '0.68rem',
              fontWeight: 600,
              color: 'var(--ml-color-danger)',
              background:
                'color-mix(in srgb, var(--ml-color-danger) 8%, var(--ml-glass-surface-bg, transparent))',
              border: '1px solid rgba(192, 57, 43, 0.25)',
              borderRadius: '10px',
              padding: '0.35rem 0.65rem',
              cursor: 'pointer',
            }}
          >
            <Trash2 size={12} /> Clear pin
          </button>
        )}
      </div>
    </div>
  );
};
