import React from 'react';
import { Building2 } from 'lucide-react';
import { typography, radius } from '@styles/tokens';
import SourceBadge from '../components/crm/SourceBadge';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import BeamSweep from './BeamSweep';

/**
 * The record's identity card: monogram, name, organization, and where this
 * donor's data came from. Extracted from the panel when the record became the
 * hub, so the panel file stays a composition rather than a wall of chrome.
 */
interface ProfileHeaderProps {
  name: string;
  orgName?: string;
  sources: string[];
}

const ProfileHeader = ({ name, orgName, sources }: ProfileHeaderProps) => (
  <div
    style={{
      position: 'relative',
      overflow: 'hidden',
      background: T.card,
      border: `1px solid ${T.borderSubtle}`,
      borderRadius: radius['2xl'],
      padding: '1.35rem 1.5rem',
    }}
  >
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        width: '5px',
        background: DONORS_ACCENT,
      }}
    />
    <BeamSweep />
    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', position: 'relative' }}>
      <div
        style={{
          width: '48px',
          height: '48px',
          borderRadius: '14px',
          background: DONORS_ACCENT,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.25rem',
          fontWeight: typography.extrabold,
          color: ON_ACCENT,
          flexShrink: 0,
        }}
      >
        {(name || 'A')[0].toUpperCase()}
      </div>
      <div style={{ minWidth: 0 }}>
        <h2
          style={{
            margin: 0,
            fontSize: '1.25rem',
            fontWeight: typography.bold,
            color: T.ink,
            letterSpacing: '-0.4px',
          }}
        >
          {name || 'Anonymous'}
        </h2>
        {orgName && (
          <p
            style={{
              margin: '0.2rem 0 0',
              fontSize: '0.82rem',
              color: T.muted,
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontWeight: 600,
            }}
          >
            <Building2 size={13} /> {orgName}
          </p>
        )}
        {sources.length > 0 && (
          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            {sources.map((s, i) => (
              <SourceBadge key={i} source={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  </div>
);

export default ProfileHeader;
