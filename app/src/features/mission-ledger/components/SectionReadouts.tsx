import React from 'react';

import type { Aspiration, Mission, Pillar, VoiceProfile } from '@api';

/**
 * Read-only renderers for each Mission Ledger section against the DB-shaped
 * snapshot. Used by `MissionLedgerEditingView` when no editor is open.
 *
 * The legacy `MissionLedgerView` already covers the fixture-shape render
 * path; this module is dedicated to the live DB-shape path.
 */

const sectionTitleStyle: React.CSSProperties = {
  fontSize: '1.15rem',
  fontWeight: 600,
  margin: 0,
  color: 'rgba(245, 240, 225, 0.96)',
};

const sectionBodyStyle: React.CSSProperties = {
  fontSize: '0.92rem',
  lineHeight: 1.55,
  color: 'rgba(225, 220, 205, 0.86)',
  margin: 0,
};

const sectionEmptyStyle: React.CSSProperties = {
  fontSize: '0.85rem',
  fontStyle: 'italic',
  color: 'rgba(225, 220, 205, 0.66)',
  margin: 0,
};

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  margin: 0,
  color: 'rgba(212, 175, 55, 0.92)',
};

const itemRowStyle: React.CSSProperties = { padding: '0.4rem 0' };
const resetListStyle: React.CSSProperties = { margin: 0, padding: 0, listStyle: 'none' };

export function MissionReadout({ mission }: { mission: Mission | null }) {
  if (!mission?.mission_statement) {
    return <p style={sectionEmptyStyle}>No mission statement yet. Click Edit to draft one.</p>;
  }
  return (
    <>
      <h2 style={sectionTitleStyle}>{mission.mission_statement}</h2>
      {mission.vision_statement ? <p style={sectionBodyStyle}>{mission.vision_statement}</p> : null}
      {mission.theory_of_change ? <p style={sectionBodyStyle}>{mission.theory_of_change}</p> : null}
    </>
  );
}

export function PillarsReadout({ pillars }: { pillars: Pillar[] }) {
  const active = pillars
    .filter((p) => p.archived_at === null && p.deleted_at === null)
    .sort((a, b) => a.display_order - b.display_order);

  if (active.length === 0) {
    return <p style={sectionEmptyStyle}>No active pillars yet. Click Edit to add the first.</p>;
  }
  return (
    <ul style={resetListStyle}>
      {active.map((pillar) => (
        <li key={pillar.id} data-testid={`pillar-${pillar.id}`} style={itemRowStyle}>
          <span style={{ ...sectionTitleStyle, fontSize: '1rem' }}>{pillar.name}</span>
          {pillar.description ? <p style={sectionBodyStyle}>{pillar.description}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function AspirationsReadout({ aspirations }: { aspirations: Aspiration[] }) {
  const active = aspirations.filter((a) => a.retired_at === null && a.deleted_at === null);
  if (active.length === 0) {
    return (
      <p style={sectionEmptyStyle}>
        No active aspirations yet. Click Edit to add a north-star goal.
      </p>
    );
  }
  return (
    <ul style={resetListStyle}>
      {active.map((aspiration) => (
        <li key={aspiration.id} data-testid={`aspiration-${aspiration.id}`} style={itemRowStyle}>
          <p style={sectionBodyStyle}>
            {aspiration.title}
            {aspiration.target_horizon ? (
              <span style={{ opacity: 0.7 }}> ({aspiration.target_horizon})</span>
            ) : null}
          </p>
        </li>
      ))}
    </ul>
  );
}

export interface VoiceReadoutProps {
  voiceProfile: VoiceProfile | null;
  viewerRole: 'admin' | 'volunteer' | 'donor';
}

export function VoiceReadout({ voiceProfile, viewerRole }: VoiceReadoutProps) {
  if (viewerRole !== 'admin') {
    return (
      <p style={sectionEmptyStyle}>
        The voice profile is admin-only. Ask an admin if you need it for your task.
      </p>
    );
  }
  if (voiceProfile === null) {
    return (
      <p style={sectionEmptyStyle}>
        No voice profile yet. Click Edit to define tone and do / don&apos;t examples.
      </p>
    );
  }
  return (
    <>
      {voiceProfile.tone ? (
        <p style={sectionBodyStyle}>
          <span style={{ ...sectionHeadingStyle, marginRight: '0.4rem' }}>Tone:</span>
          {voiceProfile.tone}
        </p>
      ) : null}
      {voiceProfile.style_notes ? <p style={sectionBodyStyle}>{voiceProfile.style_notes}</p> : null}
    </>
  );
}
