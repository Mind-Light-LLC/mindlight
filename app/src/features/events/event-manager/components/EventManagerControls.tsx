/**
 * The two repeating controls in the event detail view: one attendee row, and
 * the header action button.
 *
 * Split out of `EventManagerComponents.tsx` on 2026-08-25 when the detail view
 * moved into the Events feature. Every colour here used to be a literal, which
 * is why the check-in row read as a white card with near-black text on the
 * evening ground. They now resolve through `EVENT_WORKSPACE_TOKENS`, so the
 * whole surface follows the scene.
 */
import React from 'react';

import { radius, typography } from '@styles/tokens';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';
import type { AttendeeRowProps, ActionButtonProps } from './EventManagerComponents.types';

export const AttendeeRow = ({
  name,
  subtitle,
  subtitleColor,
  avatar,
  isCheckedIn,
  onCheckIn,
}: AttendeeRowProps) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '0.85rem 1rem',
      background: T.card,
      borderRadius: radius.lg,
      border: `1px solid ${T.borderSubtle}`,
      transition: 'border-color 0.15s',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <div
        style={{
          width: '34px',
          height: '34px',
          borderRadius: '50%',
          // An avatar PLACEHOLDER, not a logo plate: this shows an initial we
          // render ourselves, so it follows the scene rather than staying light.
          background: T.inkWash,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: typography.sm,
          fontWeight: '700',
          color: T.muted,
        }}
      >
        {avatar ? (
          <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          name?.charAt(0)?.toUpperCase()
        )}
      </div>
      <div>
        <div style={{ fontSize: typography.base, fontWeight: '600', color: T.ink }}>{name}</div>
        <div
          style={{
            fontSize: typography.xs,
            color: subtitleColor ?? T.muted,
            fontWeight: '500',
          }}
        >
          {subtitle}
        </div>
      </div>
    </div>
    <button
      onClick={onCheckIn}
      style={{
        padding: '0.4rem 0.85rem',
        borderRadius: radius.md,
        fontSize: typography.xs,
        fontWeight: '700',
        cursor: 'pointer',
        // Checked-in is a STATUS, so it takes the success hue, which the theme
        // contract ships per scene. The resting state is neutral, not a grey
        // literal: `rgba(0,0,0,0.03)` is invisible on the evening ground.
        background: isCheckedIn ? T.successSoft : T.inkWash,
        color: isCheckedIn ? T.success : T.muted,
        border: `1px solid ${isCheckedIn ? `color-mix(in srgb, ${T.success} 35%, transparent)` : T.borderSubtle}`,
        transition: 'all 0.15s',
      }}
    >
      {isCheckedIn ? '✓ Checked In' : 'Check In'}
    </button>
  </div>
);

export const ActionButton = ({ label, onClick, variant = 'default', icon }: ActionButtonProps) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.4rem',
      padding: '0.6rem 1rem',
      borderRadius: radius.base,
      fontSize: typography.sm,
      fontWeight: '700',
      cursor: 'pointer',
      fontFamily: '"Manrope", sans-serif',
      transition: 'all 0.15s',
      ...(variant === 'gold'
        ? { background: T.goldSoft, border: `1px solid ${T.gold}`, color: T.gold }
        : { background: T.card, border: `1px solid ${T.borderSubtle}`, color: T.muted }),
    }}
  >
    {icon}
    {label}
  </button>
);
