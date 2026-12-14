import React from 'react';
import { useDonorSegments } from '../donor-segment-builder/useDonorSegments';
import type { SavedSegment } from '../donor-segment-builder/types';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';

/**
 * Horizontal chip row of the org's saved donor segments, above the directory.
 *
 * "All" resets to the full list; a segment chip applies that segment's stored
 * filter definition to the directory. The active chip carries the rose accent
 * (the org's own colour in the two-actor contract). No saved segments → renders
 * nothing (the Segments builder is where they get created).
 */
interface SegmentChipsProps {
  nonprofitId?: string;
  activeSegmentId: string | null;
  onSelect: (segment: SavedSegment | null) => void;
}

const baseChipStyle: React.CSSProperties = {
  padding: '0.35rem 0.8rem',
  borderRadius: '999px',
  fontFamily: '"Manrope", sans-serif',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background 120ms ease, color 120ms ease, border-color 120ms ease',
};

const chipStyle = (active: boolean): React.CSSProperties => ({
  ...baseChipStyle,
  background: active ? DONORS_ACCENT : 'transparent',
  color: active ? '#fff' : DONOR_WORKSPACE_TOKENS.muted,
  border: active
    ? `1px solid ${DONORS_ACCENT}`
    : '1px solid var(--ml-color-border-subtle, rgba(26, 26, 23, 0.12))',
});

const SegmentChips = ({ nonprofitId, activeSegmentId, onSelect }: SegmentChipsProps) => {
  const { savedSegments } = useDonorSegments(nonprofitId);

  // No saved segments → nothing to show (they're built on the Segments surface).
  if (savedSegments.length === 0) return null;

  const allActive = activeSegmentId === null;

  return (
    <div
      role="group"
      aria-label="Donor segments"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <button
        type="button"
        onClick={() => onSelect(null)}
        aria-pressed={allActive}
        style={chipStyle(allActive)}
      >
        All
      </button>
      {savedSegments.map((segment) => {
        const active = segment.id === activeSegmentId;
        return (
          <button
            key={segment.id}
            type="button"
            onClick={() => onSelect(segment)}
            aria-pressed={active}
            style={chipStyle(active)}
            title={`Apply the "${segment.name}" segment to the directory`}
          >
            {segment.name}
          </button>
        );
      })}
    </div>
  );
};

export default SegmentChips;
