/**
 * Admission: free, ticketed, or suggested donation, plus price, room size, and
 * who can see the event.
 *
 * Price and capacity are chips with a custom escape rather than bare number
 * inputs, because "$50" and "100 guests" are the answers almost every time and
 * an empty number field gives the organizer nothing to react to.
 */
import React, { useState } from 'react';
import { Eye, Lock } from 'lucide-react';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

import { Chip, ChipRow, Section } from './ComposerPrimitives';
import { SliderField } from './SliderField';
import { ADMISSION_OPTIONS } from './eventPresets';

export interface AdmissionFieldProps {
  eventType: string;
  ticketPrice: string;
  maxCapacity: string;
  isPublic: boolean;
  onUpdate: (field: string, value: unknown) => void;
}

export function AdmissionField({
  eventType,
  ticketPrice,
  maxCapacity,
  isPublic,
  onUpdate,
}: AdmissionFieldProps) {
  // Uncapped is remembered separately from the value: an empty capacity means
  // no limit, but so does a field somebody just cleared while typing.
  const [uncapped, setUncapped] = useState(!maxCapacity);
  const chargesMoney = eventType === 'paid' || eventType === 'donation_suggested';

  return (
    <>
      <Section label="Admission">
        <ChipRow>
          {ADMISSION_OPTIONS.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              hint={option.hint}
              selected={eventType === option.id}
              onSelect={() => {
                onUpdate('event_type', option.id);
                // A free event has no price; leaving a stale one behind would
                // show a dollar amount on a ticket nobody is charged for.
                if (option.id === 'free') onUpdate('ticket_price', '');
              }}
            />
          ))}
        </ChipRow>

        {chargesMoney ? (
          <SliderField
            label="Ticket price"
            value={ticketPrice}
            onChange={(v) => onUpdate('ticket_price', v)}
            min={0}
            max={500}
            prefix="$"
            unit="Drag for a rough figure, type for an exact one. Above $500 just type it."
          />
        ) : null}
      </Section>

      <Section label="Room size" hint="Caps how many can register">
        {/*
          Uncapped is a real answer, not zero, and a slider has no way to say it.
          The toggle carries that state and the track is disabled underneath, so
          the control cannot claim a room size the event does not have.
        */}
        <ChipRow>
          <Chip
            label="Set a limit"
            selected={!uncapped}
            onSelect={() => {
              setUncapped(false);
              if (!maxCapacity) onUpdate('max_capacity', '100');
            }}
          />
          <Chip
            label="No limit"
            selected={uncapped}
            onSelect={() => {
              setUncapped(true);
              onUpdate('max_capacity', '');
            }}
          />
        </ChipRow>

        <SliderField
          label="Room size"
          value={maxCapacity}
          onChange={(v) => onUpdate('max_capacity', v)}
          min={1}
          max={500}
          unit="guests"
          disabled={uncapped}
          disabledText="No limit"
        />
      </Section>

      <Section label="Who can see it">
        <ChipRow>
          <Chip
            label="Public"
            hint="Listed on your page and the map"
            icon={Eye}
            selected={isPublic}
            onSelect={() => onUpdate('is_public', true)}
          />
          <Chip
            label="Private"
            hint="Only people with the link"
            icon={Lock}
            selected={!isPublic}
            onSelect={() => onUpdate('is_public', false)}
          />
        </ChipRow>
        {!isPublic ? (
          <p style={{ margin: 0, fontSize: '0.76rem', color: T.muted }}>
            A private event is not geocoded onto the discovery map, so its location stays off the
            public map entirely.
          </p>
        ) : null}
      </Section>
    </>
  );
}
