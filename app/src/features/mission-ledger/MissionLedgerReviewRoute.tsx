import React from 'react';
import { useNavigate, useParams } from 'react-router';

import { LoadingState, MlGlassPanel } from '@components/ui';

import { useMissionLedgerReview } from './hooks/useMissionLedgerReview';
import { MissionLedgerReviewFlow } from './MissionLedgerReviewFlow';

/**
 * Route surface for "review your starter Ledger".
 *
 * This is the human checkpoint the bootstrapper was always written to feed:
 * it composes mission, pillars, aspirations, and a voice profile from public
 * data, marks the run `pending_review` in `audit_logs`, and stops. Until this
 * route existed there was nowhere to see or accept any of it, so the component
 * built for the job in Sprint 1.2 sat unmounted and the function had no caller.
 *
 * Mounted at `/mission-ledger/:nonprofitId/review` behind `withDashboardAccess`.
 */

const pageStyle: React.CSSProperties = {
  maxWidth: '56rem',
  margin: '0 auto',
  padding: '2rem 1.25rem 4rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
  padding: '1.25rem 1.5rem',
};

const titleStyle: React.CSSProperties = {
  fontSize: '1.35rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary, #F5F1E6)',
  margin: 0,
};

const subtitleStyle: React.CSSProperties = {
  fontSize: '0.9rem',
  lineHeight: 1.5,
  color: 'var(--ml-color-text-muted, rgba(225, 220, 205, 0.75))',
  margin: 0,
};

const noticeStyle: React.CSSProperties = {
  padding: '0.85rem 1.25rem',
  fontSize: '0.82rem',
  color: 'var(--ml-color-text-muted, rgba(225, 220, 205, 0.75))',
};

export function MissionLedgerReviewRoute() {
  const { nonprofitId } = useParams<{ nonprofitId: string }>();
  const navigate = useNavigate();
  const { phase, snapshot, errorMessage, refresh } = useMissionLedgerReview(nonprofitId);

  const onAccepted = React.useCallback(() => {
    // The review flow owns its own accept lifecycle; re-read so the page
    // reflects whatever landed, then send the admin back to their workspace.
    void refresh().then(() => {
      if (nonprofitId) navigate(`/dashboard/${nonprofitId}`, { replace: true });
    });
  }, [navigate, nonprofitId, refresh]);

  if (phase === 'error' && !snapshot) {
    return (
      <div style={pageStyle}>
        <MlGlassPanel as="section" style={headerStyle} data-testid="mission-ledger-review-error">
          <h1 style={titleStyle}>We could not load your mission</h1>
          <p style={subtitleStyle}>
            {errorMessage || 'Something went wrong reading your organization record.'}
          </p>
        </MlGlassPanel>
      </div>
    );
  }

  if (phase === 'loading' || !snapshot) {
    return (
      <div style={pageStyle} data-testid="mission-ledger-review-loading">
        <LoadingState label="Loading your mission" />
      </div>
    );
  }

  const bootstrapping = phase === 'bootstrapping';

  return (
    <div style={pageStyle} data-testid="mission-ledger-review-route">
      <MlGlassPanel as="section" style={headerStyle}>
        <h1 style={titleStyle}>Review your starter mission</h1>
        <p style={subtitleStyle}>
          Mind Light composed this from your IRS record and your own website. Nothing here reaches
          Phil or your public profile until you keep it. Edit anything that is not quite right, and
          discard whatever does not belong.
        </p>
      </MlGlassPanel>

      {errorMessage ? (
        <MlGlassPanel as="section" style={noticeStyle} data-testid="mission-ledger-review-notice">
          We could not finish composing every section: {errorMessage} Anything already saved is
          shown below.
        </MlGlassPanel>
      ) : null}

      <MissionLedgerReviewFlow
        // `isBootstrapping` drives the flow's own loading shell while the
        // starter is still being composed.
        snapshot={bootstrapping ? { ...snapshot, isBootstrapping: true } : snapshot}
        // Display hint only. The route sits behind `withDashboardAccess`, and
        // the voice profile is gated at the database by
        // `voice_profile_select_admin` (role_tier <= 1), so a non-admin's read
        // returns nothing regardless of what is passed here.
        viewerRole="admin"
        onBulkAcceptCommit={onAccepted}
      />
    </div>
  );
}

export default MissionLedgerReviewRoute;
