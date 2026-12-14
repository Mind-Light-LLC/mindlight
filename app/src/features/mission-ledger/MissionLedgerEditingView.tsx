import React, { useState } from 'react';

import { MlGlassPanel } from '@components/ui';
import type { Aspiration, Mission, Pillar, VoiceProfile } from '@api';

import { AspirationsEditor } from './editors/AspirationsEditor';
import { MissionEditor } from './editors/MissionEditor';
import { PillarsEditor } from './editors/PillarsEditor';
import { VoiceProfileEditor } from './editors/VoiceProfileEditor';
import { RevisionHistoryPanel } from './components/RevisionHistoryPanel';
import {
  AspirationsReadout,
  MissionReadout,
  PillarsReadout,
  VoiceReadout,
} from './components/SectionReadouts';
import { useMissionLedgerEditing, type LedgerSectionKey } from './hooks/useMissionLedgerEditing';
import type { MissionLedgerViewerRole } from './MissionLedgerView';

export interface MissionLedgerEditingSnapshot {
  nonprofitId: string;
  mission: Mission | null;
  pillars: Pillar[];
  aspirations: Aspiration[];
  voiceProfile: VoiceProfile | null;
}

export interface MissionLedgerEditingViewProps {
  snapshot: MissionLedgerEditingSnapshot;
  viewerRole: MissionLedgerViewerRole;
  /**
   * Called after any successful save so the parent can refetch the live
   * snapshot. The hook also bumps an internal counter that triggers the
   * revision panel to refetch.
   */
  onSaved?: () => void | Promise<void>;
  className?: string;
  'data-testid'?: string;
}

const sectionStyle: React.CSSProperties = {
  padding: '1.25rem 1.5rem',
  marginBottom: '1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
};

const sectionHeaderRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
};

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  margin: 0,
  color: 'rgba(212, 175, 55, 0.92)',
};

const containerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

const toggleButtonStyle: React.CSSProperties = {
  padding: '0.4rem 0.8rem',
  borderRadius: '8px',
  border: '1px solid rgba(212, 175, 55, 0.4)',
  background: 'transparent',
  color: 'rgba(212, 175, 55, 0.92)',
  fontSize: '0.78rem',
  fontWeight: 700,
  cursor: 'pointer',
};

interface SectionShellProps {
  testId: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  canEdit: boolean;
}

function SectionShell({ testId, label, open, onToggle, children, canEdit }: SectionShellProps) {
  return (
    <MlGlassPanel as="section" data-testid={testId} style={sectionStyle}>
      <div style={sectionHeaderRowStyle}>
        <p style={sectionHeadingStyle}>{label}</p>
        {canEdit ? (
          <button
            type="button"
            data-testid={`${testId}-toggle`}
            onClick={onToggle}
            style={toggleButtonStyle}
          >
            {open ? 'Done' : 'Edit'}
          </button>
        ) : null}
      </div>
      {children}
    </MlGlassPanel>
  );
}

/**
 * Editing-enabled mirror of `MissionLedgerView`. Takes the same logical
 * snapshot but typed against the DB tables (so the writes can target the
 * real shape). Read-only sections render inline; each section has an Edit
 * toggle that swaps in the matching editor and the revision history panel.
 */
export function MissionLedgerEditingView({
  snapshot,
  viewerRole,
  onSaved,
  className,
  'data-testid': testId = 'mission-ledger-editing-view',
}: MissionLedgerEditingViewProps) {
  const isAdmin = viewerRole === 'admin';
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSaved = async (_section: LedgerSectionKey) => {
    setRefreshKey((value) => value + 1);
    if (onSaved) await onSaved();
  };

  const editing = useMissionLedgerEditing({
    nonprofitId: snapshot.nonprofitId,
    onSaved: handleSaved,
  });

  const { state, toggleSection, closeAll } = editing;
  const missionOpen = state.openSection === 'mission';
  const pillarsOpen = state.openSection === 'pillars';
  const aspirationsOpen = state.openSection === 'aspirations';
  const voiceOpen = state.openSection === 'voice_profile';

  return (
    <div className={className} data-testid={testId} style={containerStyle}>
      <SectionShell
        testId="mission-ledger-editing-section-mission"
        label="Mission"
        open={missionOpen}
        onToggle={() => toggleSection('mission')}
        canEdit={isAdmin}
      >
        {missionOpen && isAdmin ? (
          <MissionEditor
            mission={snapshot.mission}
            busy={state.busy.mission}
            error={state.error.mission}
            onSave={editing.saveMission}
            onCancel={closeAll}
          />
        ) : (
          <MissionReadout mission={snapshot.mission} />
        )}
        <RevisionHistoryPanel
          nonprofitId={snapshot.nonprofitId}
          section="mission"
          refreshKey={refreshKey}
        />
      </SectionShell>

      <SectionShell
        testId="mission-ledger-editing-section-pillars"
        label="Pillars"
        open={pillarsOpen}
        onToggle={() => toggleSection('pillars')}
        canEdit={isAdmin}
      >
        {pillarsOpen && isAdmin ? (
          <PillarsEditor
            pillars={snapshot.pillars}
            busy={state.busy.pillars}
            error={state.error.pillars}
            onCreate={editing.createPillar}
            onUpdate={editing.updatePillar}
            onArchive={editing.archivePillar}
            onCancel={closeAll}
          />
        ) : (
          <PillarsReadout pillars={snapshot.pillars} />
        )}
        <RevisionHistoryPanel
          nonprofitId={snapshot.nonprofitId}
          section="pillars"
          refreshKey={refreshKey}
        />
      </SectionShell>

      <SectionShell
        testId="mission-ledger-editing-section-aspirations"
        label="Aspirations"
        open={aspirationsOpen}
        onToggle={() => toggleSection('aspirations')}
        canEdit={isAdmin}
      >
        {aspirationsOpen && isAdmin ? (
          <AspirationsEditor
            aspirations={snapshot.aspirations}
            pillars={snapshot.pillars}
            busy={state.busy.aspirations}
            error={state.error.aspirations}
            onCreate={editing.createAspiration}
            onUpdate={editing.updateAspiration}
            onRetire={editing.retireAspiration}
            onCancel={closeAll}
          />
        ) : (
          <AspirationsReadout aspirations={snapshot.aspirations} />
        )}
        <RevisionHistoryPanel
          nonprofitId={snapshot.nonprofitId}
          section="aspirations"
          refreshKey={refreshKey}
        />
      </SectionShell>

      <SectionShell
        testId="mission-ledger-editing-section-voice"
        label="Voice profile"
        open={voiceOpen}
        onToggle={() => toggleSection('voice_profile')}
        canEdit={isAdmin}
      >
        {voiceOpen && isAdmin ? (
          <VoiceProfileEditor
            voiceProfile={snapshot.voiceProfile}
            busy={state.busy.voice_profile}
            error={state.error.voice_profile}
            onSave={editing.saveVoiceProfile}
            onCancel={closeAll}
          />
        ) : (
          <VoiceReadout voiceProfile={snapshot.voiceProfile} viewerRole={viewerRole} />
        )}
        {isAdmin ? (
          <RevisionHistoryPanel
            nonprofitId={snapshot.nonprofitId}
            section="voice_profile"
            refreshKey={refreshKey}
          />
        ) : null}
      </SectionShell>
    </div>
  );
}
