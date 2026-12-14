import React from 'react';

import { LoadingState, MlGlassPanel } from '@components/ui';

import type { MissionLedgerSnapshot } from './fixtures/missionLedgerFixture';
import type { MissionLedgerViewerRole } from './MissionLedgerView';
import { AspirationsReviewSection } from './reviewFlow/AspirationsReviewSection';
import { MissionReviewSection } from './reviewFlow/MissionReviewSection';
import { PillarsReviewSection } from './reviewFlow/PillarsReviewSection';
import { useReviewFlowState } from './reviewFlow/useReviewFlowState';
import { VoiceProfileReviewSection } from './reviewFlow/VoiceProfileReviewSection';

/**
 * Sprint 1.2 review flow — the "review your starter Ledger" surface.
 *
 * The bootstrapper edge function writes a draft Ledger server-side
 * (see `supabase/functions/mission-ledger-bootstrapper/`). This view
 * is what the admin sees when they land on the dashboard for the
 * first time after that edge function completes. The admin walks
 * through every drafted row and keeps, edits, or discards each one
 * before the Ledger lands in the public surface.
 *
 * Wave 2 scope: local state only. The per-row decisions and bulk
 * accept do NOT persist anywhere; Sprint 1.4 swaps the local
 * reducer for real network calls into `src/api/domains/missionLedger.ts`
 * without changing the component surface.
 */
export interface MissionLedgerReviewFlowProps {
  /**
   * Draft snapshot from the bootstrapper. The `isBootstrapping` flag
   * gates between the loading shell and the review surface.
   */
  snapshot: MissionLedgerSnapshot;
  viewerRole: MissionLedgerViewerRole;
  className?: string;
  'data-testid'?: string;
  /**
   * Wave-3 hook for the eventual Sprint 1.4 wiring. Receives the
   * final review state when the admin commits the bulk accept. In
   * Wave 2 nobody passes this in — the component just reaches the
   * `accepted` terminal state and renders a confirmation banner.
   */
  onBulkAcceptCommit?: () => void;
}

const containerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

const acceptBarStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.85rem',
  padding: '1rem 1.25rem',
  marginTop: '0.75rem',
};

const acceptButtonStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  padding: '0.55rem 1.1rem',
  background: 'rgba(212, 175, 55, 0.18)',
  color: '#F4D050',
  border: '1px solid rgba(212, 175, 55, 0.5)',
  borderRadius: '999px',
  fontSize: '0.78rem',
  fontWeight: 700,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  cursor: 'pointer',
};

const cancelButtonStyle: React.CSSProperties = {
  ...acceptButtonStyle,
  background: 'transparent',
  color: 'rgba(225, 220, 205, 0.75)',
  borderColor: 'rgba(225, 220, 205, 0.3)',
};

function isBootstrappingSnapshot(snapshot: MissionLedgerSnapshot): boolean {
  if (snapshot.isBootstrapping) return true;
  const noMission = !snapshot.mission || !snapshot.mission.statement;
  const noPillars = snapshot.pillars.length === 0;
  const noAspirations = snapshot.aspirations.length === 0;
  return noMission && noPillars && noAspirations;
}

export function MissionLedgerReviewFlow({
  snapshot,
  viewerRole,
  className,
  'data-testid': testId = 'mission-ledger-review-flow',
  onBulkAcceptCommit,
}: MissionLedgerReviewFlowProps) {
  const controller = useReviewFlowState(snapshot);
  const bootstrapping = isBootstrappingSnapshot(snapshot);

  // Donors never see the review flow (RLS denies the underlying
  // tables anyway). Render a tasteful empty state so the route does
  // not flash a confusing skeleton.
  if (viewerRole === 'donor') {
    return (
      <div className={className} data-testid={testId} style={containerStyle}>
        <MlGlassPanel
          as="section"
          data-testid="mission-ledger-review-donor-empty"
          style={{ padding: '1.25rem 1.5rem' }}
        >
          This mission review is for the organization&apos;s admins. Donors see the public mission
          on the discovery directory once it is published.
        </MlGlassPanel>
      </div>
    );
  }

  if (bootstrapping) {
    return (
      <div className={className} data-testid={testId} style={containerStyle}>
        <MlGlassPanel
          as="section"
          variant="banner"
          data-testid="mission-ledger-review-bootstrapping"
        >
          Phil is preparing your mission. This usually takes under a minute.
        </MlGlassPanel>
        <LoadingState
          variant="skeleton"
          label="Drafting mission, pillars, aspirations, and voice profile…"
        />
      </div>
    );
  }

  const handleCommit = () => {
    controller.commitBulkAccept();
    onBulkAcceptCommit?.();
  };

  const accepted = controller.bulkAcceptStatus === 'accepted';
  const confirming = controller.bulkAcceptStatus === 'confirming';
  const allDisabled = accepted;

  return (
    <div className={className} data-testid={testId} style={containerStyle}>
      <MlGlassPanel as="section" variant="banner" data-testid="mission-ledger-review-intro">
        Review your starter mission · {controller.pendingCount} row
        {controller.pendingCount === 1 ? '' : 's'} need attention
      </MlGlassPanel>

      <MissionReviewSection
        mission={snapshot.mission}
        state={controller.state.mission}
        disabled={allDisabled}
        onDecision={(decision) => controller.setMissionDecision(decision)}
        onEdit={(patch) => controller.setMissionEdit(patch)}
      />

      <PillarsReviewSection
        pillars={snapshot.pillars}
        states={controller.state.pillars}
        disabled={allDisabled}
        onDecision={(id, decision) => controller.setPillarDecision(id, decision)}
        onEdit={(id, patch) => controller.setPillarEdit(id, patch)}
      />

      <AspirationsReviewSection
        aspirations={snapshot.aspirations}
        states={controller.state.aspirations}
        disabled={allDisabled}
        onDecision={(id, decision) => controller.setAspirationDecision(id, decision)}
        onEdit={(id, patch) => controller.setAspirationEdit(id, patch)}
      />

      <VoiceProfileReviewSection
        voiceProfile={snapshot.voiceProfile}
        state={controller.state.voiceProfile}
        viewerRole={viewerRole}
        disabled={allDisabled}
        onDecision={(decision) => controller.setVoiceDecision(decision)}
        onEdit={(patch) => controller.setVoiceEdit(patch)}
      />

      <MlGlassPanel
        as="section"
        data-testid="mission-ledger-review-accept-bar"
        style={acceptBarStyle}
      >
        {accepted ? (
          <p
            data-testid="mission-ledger-review-accepted"
            style={{ margin: 0, color: '#86EFAC', fontWeight: 600 }}
          >
            Starter mission accepted. These choices stay on this screen until they are saved.
          </p>
        ) : confirming ? (
          <>
            <p style={{ margin: 0, color: 'rgba(225, 220, 205, 0.85)' }}>
              Accept every row Phil drafted? Pending rows will be Kept; Edits and Discards stay as
              you set them.
            </p>
            <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
              <button
                type="button"
                style={cancelButtonStyle}
                onClick={controller.cancelBulkAccept}
                data-testid="mission-ledger-review-cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                style={acceptButtonStyle}
                onClick={handleCommit}
                data-testid="mission-ledger-review-confirm"
              >
                Confirm accept
              </button>
            </div>
          </>
        ) : (
          <>
            <p style={{ margin: 0, color: 'rgba(225, 220, 205, 0.85)' }}>
              Ready to publish? You can still edit rows individually after accepting.
            </p>
            <button
              type="button"
              style={acceptButtonStyle}
              onClick={controller.requestBulkAccept}
              data-testid="mission-ledger-review-accept"
            >
              Accept starter mission
            </button>
          </>
        )}
      </MlGlassPanel>
    </div>
  );
}
