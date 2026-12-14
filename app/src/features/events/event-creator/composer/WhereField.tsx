/**
 * Where the event happens: in person at a searched address, or online at a link.
 *
 * The address box is `GooglePlacesInput`, the platform's single source of truth
 * for address entry. It tries Google Places and falls back to Mapbox geocoding,
 * and either way it lists matches as you type and fills the full formatted
 * address, city, state, and coordinates on selection. Those coordinates are what
 * put the event on the discovery map, so a hand-typed venue string that was
 * never geocoded is a pin that never appears.
 *
 * A selected venue is shown back as a confirmed card rather than left sitting in
 * the input, so "did it take my address" is answerable at a glance.
 */
import React from 'react';
import { Check, Globe, MapPin, X } from 'lucide-react';

import GooglePlacesInput from '@components/ui/GooglePlacesInput';
import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

import { Chip, ChipRow, Section, TextField } from './ComposerPrimitives';

/** The subset of `GooglePlacesInput`'s PlaceResult this field consumes. */
export interface PlaceSelection {
  formatted_address?: string;
  name?: string;
  city?: string;
  state_code?: string;
  state?: string;
  lat?: number;
  lng?: number;
}

export interface WhereFieldProps {
  isVirtual: boolean;
  location: string;
  virtualLink: string;
  latitude: number | null;
  longitude: number | null;
  onUpdate: (field: string, value: unknown) => void;
}

export function WhereField({
  isVirtual,
  location,
  virtualLink,
  latitude,
  longitude,
  onUpdate,
}: WhereFieldProps) {
  const hasCoords = typeof latitude === 'number' && typeof longitude === 'number';

  const handleSelect = (place: PlaceSelection | null) => {
    if (!place) return;
    // Prefer the point-of-interest name ("Fox Theatre") over the bare street
    // line when Google/Mapbox gives one, and keep the full address as the venue.
    const label = place.name && place.name !== place.formatted_address ? place.name : '';
    onUpdate('location', place.formatted_address || label || '');
    onUpdate('venue', label);
  };

  const clearVenue = () => {
    onUpdate('location', '');
    onUpdate('venue', '');
    onUpdate('latitude', null);
    onUpdate('longitude', null);
  };

  return (
    <Section
      label="Where"
      hint={isVirtual ? 'Guests join by link' : 'Search to fill in the address'}
    >
      <ChipRow>
        <Chip
          label="In person"
          icon={MapPin}
          selected={!isVirtual}
          onSelect={() => onUpdate('is_virtual', false)}
        />
        <Chip
          label="Online"
          icon={Globe}
          selected={isVirtual}
          onSelect={() => onUpdate('is_virtual', true)}
        />
      </ChipRow>

      {isVirtual ? (
        <TextField
          label="Event link"
          value={virtualLink}
          onChange={(v) => onUpdate('virtual_link', v)}
          placeholder="https://zoom.us/j/..."
        />
      ) : location && hasCoords ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.65rem',
            padding: '0.75rem 0.85rem',
            borderRadius: '12px',
            background: T.accentSoft,
            border: `1px solid ${T.accent}`,
          }}
        >
          <Check size={16} color={T.accent} style={{ marginTop: '0.15rem', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: T.ink }}>{location}</div>
            <div style={{ fontSize: '0.74rem', color: T.muted, marginTop: '0.15rem' }}>
              Pinned, so this event shows on the map
            </div>
          </div>
          <button
            type="button"
            onClick={clearVenue}
            aria-label="Clear the selected address"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: T.muted,
              padding: '0.1rem',
              display: 'flex',
            }}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <GooglePlacesInput
          value={location}
          onChange={(v: string) => onUpdate('location', v)}
          onSelect={handleSelect}
          onCoords={(lat: number | null, lng: number | null) => {
            onUpdate('latitude', lat);
            onUpdate('longitude', lng);
          }}
          placeholder="Search a venue, address, or neighborhood"
          showMap={false}
          compact
        />
      )}
    </Section>
  );
}
