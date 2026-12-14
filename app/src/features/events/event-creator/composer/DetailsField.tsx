/**
 * The optional extras: dress code, food, parking, and the rest.
 *
 * These used to be a second wizard step showing every field at once. Here they
 * are chips, and tapping one reveals exactly one short input. An organizer who
 * has nothing to add sees nothing to fill in, which is the common case.
 */
import React from 'react';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

import { ParkingPinPicker } from '../components/ParkingPinPicker';
import { Chip, ChipRow, Section, inputStyle } from './ComposerPrimitives';
import { DETAIL_CHIPS } from './eventPresets';

export interface DetailsFieldProps {
  activeFeatures: string[];
  eventData: Record<string, unknown>;
  onToggleFeature: (id: string) => void;
  onUpdate: (field: string, value: unknown) => void;
}

/** Coerce a stored coordinate back to a number, or null when unset. */
const coord = (value: unknown): number | null => (typeof value === 'number' ? value : null);

export function DetailsField({
  activeFeatures,
  eventData,
  onToggleFeature,
  onUpdate,
}: DetailsFieldProps) {
  const active = DETAIL_CHIPS.filter((chip) => activeFeatures.includes(chip.id));

  return (
    <Section label="Add details" hint="All optional">
      <ChipRow>
        {DETAIL_CHIPS.map((chip) => (
          <Chip
            key={chip.id}
            label={chip.label}
            selected={activeFeatures.includes(chip.id)}
            onSelect={() => onToggleFeature(chip.id)}
          />
        ))}
      </ChipRow>

      {active.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {active.map((chip) => (
            <div key={chip.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 600, color: T.muted }}>
                  {chip.label}
                </span>
                <input
                  type="text"
                  value={String(eventData[chip.field] ?? '')}
                  onChange={(e) => onUpdate(chip.field, e.target.value)}
                  placeholder={chip.placeholder}
                  style={inputStyle}
                />
              </label>
              {/*
                Parking keeps its optional map pin. The lot is often not the
                venue, and this pin is what the confirmation email and the public
                event page point guests at. It was previously buried in step two
                of the wizard; it now appears only when Parking is switched on.
              */}
              {chip.id === 'parking' ? (
                <ParkingPinPicker
                  venueLat={coord(eventData.latitude)}
                  venueLng={coord(eventData.longitude)}
                  parkingLat={coord(eventData.parking_lat)}
                  parkingLng={coord(eventData.parking_lng)}
                  onParkingCoordsChange={(lat, lng) => {
                    onUpdate('parking_lat', lat);
                    onUpdate('parking_lng', lng);
                  }}
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </Section>
  );
}
