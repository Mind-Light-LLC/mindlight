import React from 'react';
import { Navigation } from 'lucide-react';

interface SelectedAddressPreviewProps {
  value: string;
  coords: { lat: number; lng: number } | null;
  mapUrl: string | null;
  mapLoaded: boolean;
  setMapLoaded: (loaded: boolean) => void;
}

const SelectedAddressPreview = ({
  value,
  coords,
  mapUrl,
  mapLoaded,
  setMapLoaded,
}: SelectedAddressPreviewProps) => {
  return (
    <div style={{ marginTop: '0.75rem' }}>
      {/* Address chip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.6rem 0.8rem',
          background: 'var(--ml-color-bg-surface, #f4f4f5)',
          borderRadius: '10px',
          border: '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.08))',
          marginBottom: '0.5rem',
        }}
      >
        <Navigation size={13} color="#D4AF37" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: '0.8rem', fontWeight: '600', color: '#444', flex: 1 }}>
          {value}
        </span>
        {coords && (
          <span
            style={{
              fontSize: '0.6rem',
              color: '#bbb',
              fontWeight: '600',
              whiteSpace: 'nowrap',
            }}
          >
            {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
          </span>
        )}
      </div>

      {/* Map preview (Mapbox static since it's already set up) */}
      {mapUrl && (
        <div
          style={{
            width: '100%',
            height: '140px',
            borderRadius: '14px',
            overflow: 'hidden',
            position: 'relative',
            border: '1px solid rgba(0,0,0,0.06)',
            boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
          }}
        >
          <img
            src={mapUrl}
            alt="Location preview"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onLoad={() => setMapLoaded(true)}
          />
          {!mapLoaded && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'var(--ml-color-bg-surface, #f4f4f5)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#bbb',
                fontSize: '0.75rem',
                fontWeight: '600',
              }}
            >
              Loading map...
            </div>
          )}
          <div
            style={{
              position: 'absolute',
              bottom: '6px',
              right: '6px',
              background: 'rgba(0,0,0,0.65)',
              color: '#fff',
              padding: '0.2rem 0.5rem',
              borderRadius: '6px',
              fontSize: '0.5rem',
              fontWeight: '700',
              letterSpacing: '0.5px',
            }}
          >
            📍 LOCATION
          </div>
        </div>
      )}
    </div>
  );
};

export default SelectedAddressPreview;
