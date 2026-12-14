import React, { useMemo, useState } from 'react';
import { GRANT_WORKSPACE_TOKENS as T, URGENT } from '../workspace-v2/grantWorkspaceTokens';
import RuledOutList from './RuledOutList';
import { useDiscoveryDismissals } from './useDiscoveryDismissals';
import { withoutDismissed, type RuledOutRow } from './ruledOutModel';

/**
 * DiscoveryFeedbackPanel — the ruled-out half of the discovery ladder, on the
 * board, with its correction wired.
 *
 * The container for `RuledOutList`: it owns the dismissal state and the write,
 * so the list itself stays presentational and trivially testable.
 *
 * Renders NOTHING when there are no exclusions to explain. That is deliberate
 * rather than an empty state: an org whose scan excluded nothing should not be
 * shown a panel apologising for having no bad news, and a placeholder here would
 * imply a screen ran when none did.
 */

export interface DiscoveryFeedbackPanelProps {
  nonprofitId: string | null;
  /** The ladder's ruled-out rows for the most recent scan. */
  rows: RuledOutRow[];
  /** Total excluded, when the ladder capped the list it returned. */
  totalCount?: number;
}

const DiscoveryFeedbackPanel: React.FC<DiscoveryFeedbackPanelProps> = ({
  nonprofitId,
  rows,
  totalCount,
}) => {
  const { dismissedUrls, correctedUrls, pendingUrl, error, correctExclusion } =
    useDiscoveryDismissals(nonprofitId);
  const [liveMessage, setLiveMessage] = useState<string>('');

  // A row this org already dismissed does not come back as a ruled-out row
  // either: they have told us twice over that they do not want to see it.
  const visible = useMemo(() => withoutDismissed(rows, dismissedUrls), [rows, dismissedUrls]);

  if (visible.length === 0) return null;

  return (
    <div style={{ display: 'grid', gap: '0.4rem' }}>
      <RuledOutList
        rows={visible}
        totalCount={totalCount}
        pendingUrl={pendingUrl}
        correctedUrls={correctedUrls}
        onCorrect={(row) => {
          void correctExclusion({
            opportunityUrl: row.opportunityUrl,
            title: row.title,
            funderName: row.funderName,
            citedUrl: row.citationUrl,
          }).then((ok) => {
            setLiveMessage(
              ok
                ? `Thanks. We will re-read the ${row.funderName || 'funder'} page for ${row.title}.`
                : '',
            );
          });
        }}
      />
      {/* The write failed. Say so: a correction that silently vanished is worse
          than no correction affordance, because the org believes it was heard. */}
      {error ? (
        <p
          role="alert"
          style={{ margin: 0, fontSize: '0.75rem', color: URGENT, fontFamily: T.font }}
        >
          We could not record that. {error}
        </p>
      ) : null}
      <p
        aria-live="polite"
        style={{ margin: 0, fontSize: '0.75rem', color: T.muted, fontFamily: T.font }}
      >
        {liveMessage}
      </p>
    </div>
  );
};

export default DiscoveryFeedbackPanel;
