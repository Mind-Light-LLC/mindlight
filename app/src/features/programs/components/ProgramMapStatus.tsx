/**
 * ProgramMapStatus — the program's location, and whether it actually reaches the
 * Giving Map.
 *
 * `nonprofit_programs.location` is free text. It is not geocoded and it is not
 * what the map reads: the map reads `nonprofit_locations`, joined back by
 * `linked_program_id`. So a card could show "Watts, CA" while that program had
 * no pin anywhere, and nothing said so. This makes the difference visible at the
 * only moment it matters, which is when you are looking at the program.
 *
 * Three states, all of them honest:
 *   linked   -> the place is on your map
 *   text only -> typed here, but no pin yet
 *   neither  -> render nothing rather than an empty field
 */
import { MapPin } from 'lucide-react';
import { colors } from '@styles/tokens';

const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';

export interface ProgramMapStatusProps {
  location?: string | null;
  /** True when a `nonprofit_locations` row links to this program and is geocoded. */
  onMap: boolean;
}

export function ProgramMapStatus({ location, onMap }: ProgramMapStatusProps) {
  const text = typeof location === 'string' ? location.trim() : '';
  if (!text && !onMap) return null;

  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
      title={
        onMap
          ? 'This program has a place on your giving map.'
          : 'Typed here only. Add it in Giving Map > Where you work to put it on the map.'
      }
    >
      <MapPin size={13} aria-hidden="true" color={onMap ? colors.successDark : undefined} />
      <span style={{ color: onMap ? colors.successDark : INK_MUTED }}>{text || 'On the map'}</span>
      {text && !onMap ? (
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.03em',
            textTransform: 'uppercase',
            opacity: 0.75,
            color: INK_MUTED,
          }}
        >
          not on map
        </span>
      ) : null}
    </span>
  );
}
