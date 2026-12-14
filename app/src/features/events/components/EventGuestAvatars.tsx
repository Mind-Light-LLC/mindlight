import React from 'react';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';
import { colors, typography } from '@styles/tokens';
import type { EventRsvpWithProfile } from '../utils/eventDisplayUtils';
import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';

interface EventGuestAvatarsProps {
  rsvps: EventRsvpWithProfile[];
  maxVisible?: number;
}

export function EventGuestAvatars({ rsvps, maxVisible = 5 }: EventGuestAvatarsProps) {
  const visible = rsvps.slice(0, maxVisible);
  const overflow = Math.max(0, rsvps.length - maxVisible);

  if (rsvps.length === 0) {
    return <span style={{ fontSize: typography.sm, color: T.muted }}>Be the first to RSVP</span>;
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
      <div style={{ display: 'flex' }}>
        {visible.map((rsvp, index) => {
          const name = rsvp.profiles?.full_name || 'Guest';
          const src = resolveProfileAvatarSrc({
            avatarUrl: rsvp.profiles?.avatar_url,
            fullName: name,
          });
          return (
            <img
              key={`${name}-${index}`}
              src={src}
              alt={name}
              title={name}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                objectFit: 'cover',
                border: `2px solid ${colors.white}`,
                marginLeft: index === 0 ? 0 : -10,
                boxShadow: '0 1px 4px rgba(0,0,0,0.12)',
              }}
            />
          );
        })}
      </div>
      <span
        style={{
          fontSize: typography.sm,
          color: T.muted,
          fontWeight: typography.semibold,
        }}
      >
        {rsvps.length} going
        {overflow > 0 ? ` (+${overflow})` : ''}
      </span>
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: T.muted,
          flexShrink: 0,
        }}
        aria-hidden
      />
    </div>
  );
}
