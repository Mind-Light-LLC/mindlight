import React from 'react';

import { MlGlassPanel } from '@components/ui';

import type {
  MissionLedgerAspiration,
  MissionLedgerMission,
  MissionLedgerPillar,
  MissionLedgerSnapshot,
  MissionLedgerVoiceProfile,
} from './fixtures/missionLedgerFixture';

/**
 * Role the current viewer holds. Drives the redaction of the voice
 * profile section per Sprint 1.1 RLS (volunteers cannot read do/don't
 * examples). Donors do not see the Ledger at all in Sprint 1.2, but the
 * type carries the role for forward compatibility.
 */
export type MissionLedgerViewerRole = 'admin' | 'volunteer' | 'donor';

export interface MissionLedgerViewProps {
  /**
   * The full Ledger snapshot. May be the empty/bootstrap shape (all
   * fields null / arrays empty) when the org has not yet completed its
   * first sync.
   */
  snapshot: MissionLedgerSnapshot;
  /** Role of the current viewer. */
  viewerRole: MissionLedgerViewerRole;
  /** Optional className for the outer container. */
  className?: string;
  /** Optional `data-testid` override (defaults to `mission-ledger-view`). */
  'data-testid'?: string;
}

// ── Empty / bootstrap detection ────────────────────────────────────────────

function isBootstrapping(snapshot: MissionLedgerSnapshot): boolean {
  if (snapshot.isBootstrapping) return true;
  const noMission = !snapshot.mission || !snapshot.mission.statement;
  const noPillars = snapshot.pillars.length === 0;
  const noAspirations = snapshot.aspirations.length === 0;
  return noMission && noPillars && noAspirations;
}

// ── Inline styles (kept colocated to avoid a separate CSS file in Wave 0) ──

const sectionStyle: React.CSSProperties = {
  padding: '1.25rem 1.5rem',
  marginBottom: '1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
};

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  margin: 0,
  color: 'rgba(212, 175, 55, 0.92)',
};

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

const listStyle: React.CSSProperties = {
  margin: 0,
  paddingLeft: '1.1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
};

const containerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

// ── Section components ─────────────────────────────────────────────────────

function MissionSection({ mission }: { mission: MissionLedgerMission | null }) {
  return (
    <MlGlassPanel as="section" data-testid="mission-ledger-section-mission" style={sectionStyle}>
      <p style={sectionHeadingStyle}>Mission</p>
      {mission && mission.statement ? (
        <>
          <h2 style={sectionTitleStyle}>{mission.statement}</h2>
          {mission.narrative ? <p style={sectionBodyStyle}>{mission.narrative}</p> : null}
        </>
      ) : (
        <p style={sectionEmptyStyle}>
          Phil has not yet drafted a mission statement. Once the first sync completes, it will
          appear here for an admin to review.
        </p>
      )}
    </MlGlassPanel>
  );
}

function PillarsSection({ pillars }: { pillars: MissionLedgerPillar[] }) {
  const active = pillars
    .filter((p) => p.archivedAt === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  return (
    <MlGlassPanel as="section" data-testid="mission-ledger-section-pillars" style={sectionStyle}>
      <p style={sectionHeadingStyle}>Pillars</p>
      {active.length === 0 ? (
        <p style={sectionEmptyStyle}>
          No pillars yet. Phil drafts 3 to 9 pillars during the first sync.
        </p>
      ) : (
        <ul style={listStyle}>
          {active.map((pillar) => (
            <li key={pillar.id} data-testid={`pillar-${pillar.id}`}>
              <span style={{ ...sectionTitleStyle, fontSize: '1rem' }}>{pillar.name}</span>
              <p style={sectionBodyStyle}>{pillar.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </MlGlassPanel>
  );
}

function AspirationsSection({ aspirations }: { aspirations: MissionLedgerAspiration[] }) {
  const visible = aspirations.filter((a) => a.status !== 'retired');
  return (
    <MlGlassPanel
      as="section"
      data-testid="mission-ledger-section-aspirations"
      style={sectionStyle}
    >
      <p style={sectionHeadingStyle}>Aspirations</p>
      {visible.length === 0 ? (
        <p style={sectionEmptyStyle}>
          No aspirations recorded yet. Add north-star goals after your mission is ready.
        </p>
      ) : (
        <ul style={listStyle}>
          {visible.map((aspiration) => (
            <li key={aspiration.id} data-testid={`aspiration-${aspiration.id}`}>
              <p style={sectionBodyStyle}>
                {aspiration.headline}
                {aspiration.horizon ? (
                  <span style={{ opacity: 0.7 }}> ({aspiration.horizon})</span>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </MlGlassPanel>
  );
}

function VoiceProfileSection({
  voiceProfile,
  viewerRole,
}: {
  voiceProfile: MissionLedgerVoiceProfile | null;
  viewerRole: MissionLedgerViewerRole;
}) {
  return (
    <MlGlassPanel as="section" data-testid="mission-ledger-section-voice" style={sectionStyle}>
      <p style={sectionHeadingStyle}>Voice profile</p>
      {viewerRole === 'volunteer' ? (
        <p style={sectionEmptyStyle}>
          The voice profile (do and don&apos;t examples) is admin-only. Ask an admin if you need it
          for your task.
        </p>
      ) : voiceProfile === null ? (
        <p style={sectionEmptyStyle}>
          Phil has not yet drafted a voice profile. It will appear once the first sync completes.
        </p>
      ) : (
        <>
          {voiceProfile.toneDescriptors.length > 0 ? (
            <p style={sectionBodyStyle}>
              <span style={{ ...sectionHeadingStyle, marginRight: '0.4rem' }}>Tone:</span>
              {voiceProfile.toneDescriptors.join(', ')}
            </p>
          ) : null}
          {voiceProfile.doExamples.length > 0 ? (
            <div>
              <p style={sectionHeadingStyle}>Do</p>
              <ul style={listStyle}>
                {voiceProfile.doExamples.map((line, i) => (
                  <li key={`do-${i}`} style={sectionBodyStyle}>
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {voiceProfile.dontExamples.length > 0 ? (
            <div>
              <p style={sectionHeadingStyle}>Don&apos;t</p>
              <ul style={listStyle}>
                {voiceProfile.dontExamples.map((line, i) => (
                  <li key={`dont-${i}`} style={sectionBodyStyle}>
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </MlGlassPanel>
  );
}

// ── View ───────────────────────────────────────────────────────────────────

/**
 * Read-only Mission Ledger view (Sprint 1.2 Wave 0).
 *
 * The editing UI lands in Sprint 1.4. Wave 0 renders against a local
 * fixture; Wave 1 wires to `src/api/domains/missionLedger.ts`. The view
 * is intentionally not added to the app router in Wave 0 — render it
 * via a Storybook harness or a hidden dev route until the API is in.
 */
export function MissionLedgerView({
  snapshot,
  viewerRole,
  className,
  'data-testid': testId = 'mission-ledger-view',
}: MissionLedgerViewProps) {
  const bootstrapping = isBootstrapping(snapshot);

  return (
    <div className={className} data-testid={testId} style={containerStyle}>
      {bootstrapping ? (
        <MlGlassPanel as="section" variant="banner" data-testid="mission-ledger-bootstrap-banner">
          Phil is preparing your mission. Check back after the first sync.
        </MlGlassPanel>
      ) : null}
      <MissionSection mission={snapshot.mission} />
      <PillarsSection pillars={snapshot.pillars} />
      <AspirationsSection aspirations={snapshot.aspirations} />
      <VoiceProfileSection voiceProfile={snapshot.voiceProfile} viewerRole={viewerRole} />
    </div>
  );
}
