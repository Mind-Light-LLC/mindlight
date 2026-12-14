import React, { useCallback, useEffect, useState } from 'react';

import { philTranscriptsApi, type PhilTranscriptRow } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';
import { SettingsBackButton } from './components/settingsUi';
import { PhilTranscriptCard } from './components/phil-ai/PhilTranscriptCard';
import { SettingsSection, SETTINGS_THEME as T } from './shell';

/**
 * The org's own Phil transcripts, readable by the org's own admins.
 *
 * WHY THIS EXISTS. `public.phil_turns` stores every Phil turn verbatim and was
 * service-role only from 2026-07-27, so Mind Light's graders read a customer's
 * questions and answers on a schedule while the customer had no surface to read
 * them at all. This view is the customer's half. It drills in from Phil AI the
 * same way `AuditLogViewer` does: a back control, one section, tokens only.
 *
 * WHAT A READER MUST NOT ASSUME. This component is NOT the authorization. The
 * `canManageOrganizationSettings` gate on the tab that opens it is a courtesy
 * so a non-admin is not shown a door that returns nothing. Access is decided by
 * the RLS policy added in
 * `supabase/migrations/20260903154933_phil_turns_org_admin_read.sql`, and until
 * a human applies that migration to production this view is correctly empty for
 * everyone. Empty here means "the policy returned no rows", which is why the
 * empty copy says the read succeeded rather than claiming the workspace has
 * never used Phil.
 */

export type PhilTranscriptViewerProps = {
  nonprofitId?: string;
  onBack: () => void;
  /** Back-control copy for the surface that opened the viewer. */
  backLabel?: string;
};

const PAGE_SIZE = 25;

function formatTurnTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const PhilTranscriptViewer = ({
  nonprofitId,
  onBack,
  backLabel = 'Back to Phil AI',
}: PhilTranscriptViewerProps) => {
  const [turns, setTurns] = useState<PhilTranscriptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    if (!nonprofitId) {
      setTurns([]);
      setHasMore(false);
      setErrorMessage(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    const { data, error } = await philTranscriptsApi.listOrgTranscripts({
      nonprofitId,
      limit: PAGE_SIZE,
    });
    if (error) {
      setErrorMessage(error.message);
      setTurns([]);
      setHasMore(false);
    } else {
      const rows = data ?? [];
      setTurns(rows);
      setHasMore(rows.length === PAGE_SIZE);
    }
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = useCallback(async () => {
    const last = turns[turns.length - 1];
    if (!nonprofitId || !last) return;
    setLoadingMore(true);
    const { data, error } = await philTranscriptsApi.listOrgTranscripts({
      nonprofitId,
      limit: PAGE_SIZE,
      before: last.createdAt,
    });
    if (error) {
      setErrorMessage(error.message);
    } else {
      const rows = data ?? [];
      setTurns((prev) => [...prev, ...rows]);
      setHasMore(rows.length === PAGE_SIZE);
    }
    setLoadingMore(false);
  }, [nonprofitId, turns]);

  const body = (() => {
    if (loading) {
      return <SurfaceState state="loading" shape="rows" lines={3} label="Loading Phil history" />;
    }
    if (errorMessage) {
      return (
        <SurfaceState
          state="error"
          title="Could not load Phil history"
          message={errorMessage}
          retry={() => void load()}
        />
      );
    }
    if (turns.length === 0) {
      return (
        <SurfaceState
          state="empty"
          title="No Phil history to show"
          description="The read succeeded and returned nothing. Turns appear here once someone in this workspace talks to Phil."
        />
      );
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {turns.map((turn) => (
          <PhilTranscriptCard
            key={turn.id}
            turn={turn}
            timeLabel={formatTurnTime(turn.createdAt)}
          />
        ))}
        {hasMore ? (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            style={{
              alignSelf: 'center',
              marginTop: '0.4rem',
              padding: '0.4rem 1rem',
              borderRadius: T.radiusPill,
              border: `1px solid ${T.borderStrong}`,
              background: 'transparent',
              color: T.gold,
              fontFamily: T.font,
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: loadingMore ? 'progress' : 'pointer',
            }}
          >
            {loadingMore ? 'Loading...' : 'Show older turns'}
          </button>
        ) : null}
      </div>
    );
  })();

  return (
    <div style={{ width: '100%', paddingBottom: '3rem', fontFamily: T.font }}>
      <SettingsBackButton onClick={onBack} label={backLabel} />

      <SettingsSection
        title="Phil history"
        description="Every question this workspace asked Phil and the answer it gave, newest first. Visible to owners and admins of this workspace."
      >
        <div style={{ padding: '1.35rem 1.5rem' }}>{body}</div>
      </SettingsSection>
    </div>
  );
};

export default PhilTranscriptViewer;
