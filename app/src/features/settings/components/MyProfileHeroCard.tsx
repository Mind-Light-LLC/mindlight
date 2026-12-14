import React from 'react';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { Camera } from 'lucide-react';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';

type Props = {
  fullName: string;
  email: string;
  avatarUrl: string;
  onOpenPhoto: () => void;
};

export function MyProfileHeroCard({ fullName, email, avatarUrl, onOpenPhoto }: Props) {
  const avatarSrc = resolveProfileAvatarSrc({ avatarUrl, fullName, email });

  return (
    <div
      style={{
        display: 'flex',
        gap: '1.25rem',
        alignItems: 'center',
        padding: '0.5rem 0 0.25rem',
      }}
    >
      <div style={{ position: 'relative', width: '76px', height: '76px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={onOpenPhoto}
          style={{
            width: '76px',
            height: '76px',
            borderRadius: '50%',
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 'none',
            cursor: 'pointer',
            overflow: 'hidden',
            padding: 0,
          }}
          aria-label="Change profile photo"
        >
          <img
            src={avatarSrc}
            alt=""
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </button>
        <button
          type="button"
          onClick={onOpenPhoto}
          style={{
            position: 'absolute',
            bottom: '-2px',
            right: '-2px',
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: T.gold,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            border: `2px solid ${T.card}`,
            boxShadow: '0 2px 4px rgba(0,0,0,0.18)',
            padding: 0,
          }}
          aria-label="Open photo options"
        >
          <Camera size={13} color="#fff" aria-hidden />
        </button>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <h3
          style={{
            margin: 0,
            fontSize: '1.15rem',
            fontWeight: 800,
            color: T.ink,
            letterSpacing: '-0.02em',
          }}
        >
          {fullName || 'Your profile'}
        </h3>
        <p
          style={{
            margin: '0.2rem 0 0',
            fontSize: '0.84rem',
            color: T.muted,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {email || 'No email on file'}
        </p>
      </div>
    </div>
  );
}
