import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { accentForTab } from '../shell/navigation';
import type { CardNavAffordance } from './philCardActions';

/**
 * The "Open X" control on a v3 card. Deliberately the QUIET half of the card
 * footer: Apply is a commitment and carries the gold fill, this opens a window
 * and carries a hairline and the destination's own workspace accent, so a card
 * about a grant reads purple and a card about money reads green without the
 * renderer knowing anything about either.
 *
 * The accent comes from `accentForTab`, the same map the rail and the Phil orb
 * read, so a new workspace accent lands here for free.
 *
 * Inline styles + a hover state, matching the surrounding card renderer rather
 * than introducing a second styling idiom in one file.
 *
 * No `any`. No em dashes.
 */
export interface PhilCardNavButtonProps {
  nav: CardNavAffordance;
  /** Absent renders the control disabled rather than hiding it: the door exists, this host cannot open it. */
  onActivate?: (nav: CardNavAffordance) => void;
  'data-testid'?: string;
}

export function PhilCardNavButton({
  nav,
  onActivate,
  'data-testid': testId = 'phil-card-nav',
}: PhilCardNavButtonProps) {
  const [hovered, setHovered] = React.useState(false);
  const disabled = !onActivate;
  const accent = accentForTab(nav.root);

  return (
    <button
      type="button"
      data-testid={testId}
      data-nav-target={nav.target}
      disabled={disabled}
      title={disabled ? undefined : nav.label}
      onClick={() => onActivate?.(nav)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        maxWidth: '100%',
        fontSize: '0.8rem',
        fontWeight: 650,
        padding: '0.4rem 0.7rem',
        borderRadius: 9,
        border: `1px solid ${
          disabled
            ? 'var(--ml-color-border-subtle, rgba(20, 18, 13, 0.08))'
            : `color-mix(in srgb, ${accent} ${hovered ? '42%' : '26%'}, transparent)`
        }`,
        background:
          disabled || !hovered ? 'transparent' : `color-mix(in srgb, ${accent} 8%, transparent)`,
        color: disabled ? 'var(--ml-color-text-muted, #94a3b8)' : accent,
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'background 140ms ease, border-color 140ms ease',
      }}
    >
      <span
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          minWidth: 0,
        }}
      >
        {nav.label}
      </span>
      <ArrowUpRight
        size={13}
        aria-hidden
        style={{
          flexShrink: 0,
          transform: hovered && !disabled ? 'translate(1px, -1px)' : 'none',
          transition: 'transform 140ms ease',
        }}
      />
    </button>
  );
}
