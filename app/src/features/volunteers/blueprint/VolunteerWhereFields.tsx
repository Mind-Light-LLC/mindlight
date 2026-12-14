import type { CSSProperties } from 'react';
import GooglePlacesInput from '@components/ui/GooglePlacesInput';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';
import { CHIP_STYLE, HINT_STYLE, selectedChipStyle } from './composerStyles';
import type { VolunteerOpportunityDraftPayload } from './volunteerOpportunityDraftContract';

/**
 * Where the shift happens: in-person or remote, and for in-person the resolved
 * place. Same `GooglePlacesInput` the retired wizard used, so an address still
 * resolves to city / state / zip / lat / lng in one selection; only the chrome
 * around it changed.
 */
export interface VolunteerWhereFieldsProps {
  draft: VolunteerOpportunityDraftPayload;
  accent: string;
  // eslint-disable-next-line no-unused-vars
  patch: (partial: Partial<VolunteerOpportunityDraftPayload>) => void;
}

interface ResolvedPlace {
  formatted_address?: string;
  name?: string;
  city?: string;
  state?: string;
  state_code?: string;
  zip?: string;
  lat?: number;
  lng?: number;
}

const MODES: Array<{ virtual: boolean; label: string }> = [
  { virtual: false, label: '📍 In-Person' },
  { virtual: true, label: '💻 Virtual / Remote' },
];

export function VolunteerWhereFields({
  draft,
  accent,
  patch,
}: VolunteerWhereFieldsProps): JSX.Element {
  const handleSelect = (place: ResolvedPlace | null): void => {
    if (!place) return;
    patch({
      address: place.formatted_address ?? null,
      location: place.name || place.formatted_address || null,
      city: place.city ?? null,
      state: place.state_code || place.state || null,
      zip: place.zip ?? null,
      latitude: typeof place.lat === 'number' ? place.lat : null,
      longitude: typeof place.lng === 'number' ? place.lng : null,
    });
  };

  return (
    <>
      <div role="group" aria-label="Location type" style={{ display: 'flex', gap: '0.5rem' }}>
        {MODES.map((mode) => {
          const pressed = draft.is_virtual === mode.virtual;
          return (
            <button
              key={String(mode.virtual)}
              type="button"
              aria-pressed={pressed}
              onClick={() => patch({ is_virtual: mode.virtual })}
              style={{
                ...(pressed ? selectedChipStyle(accent) : CHIP_STYLE),
                flex: 1,
                borderRadius: '12px',
              }}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      {draft.is_virtual ? (
        <span style={HINT_STYLE}>
          Volunteers join from wherever they are. Put the joining details in the description.
        </span>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <GooglePlacesInput
            value={draft.address ?? ''}
            onChange={(address: string) => patch({ address: address || null })}
            onSelect={handleSelect}
            onCoords={(lat: number, lng: number) => patch({ latitude: lat, longitude: lng })}
            placeholder="Search for address or venue..."
            showMap={false}
            compact
          />
          {draft.city ? (
            <div style={RESOLVED_STYLE}>
              <span style={{ fontWeight: 600 }}>
                {draft.city}
                {draft.state ? `, ${draft.state}` : ''}
                {draft.zip ? ` ${draft.zip}` : ''}
              </span>
              {typeof draft.latitude === 'number' && typeof draft.longitude === 'number' ? (
                <span style={{ marginLeft: 'auto', fontSize: '0.65rem', color: C.muted }}>
                  {draft.latitude.toFixed(4)}, {draft.longitude.toFixed(4)}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

const RESOLVED_STYLE: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'center',
  padding: '0.5rem 0.8rem',
  borderRadius: '10px',
  border: `1px solid ${C.borderSubtle}`,
  fontSize: '0.78rem',
  color: C.ink,
};
