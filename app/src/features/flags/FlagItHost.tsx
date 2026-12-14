import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuthSession } from '@contexts/AuthContext';
import { GlassSheet } from '@components/ui/glass';
import { typography } from '@styles/tokens';
import { collectEvidence, type FlagEvidence } from './evidence';
import { subscribeFlagIt, type FlagItDetail } from './flagItBus';
import { FlagItForm } from './FlagItForm';
import { FlagTrailPane, openFlagTrail, subscribeFlagTrail } from './FlagTrailPane';
import { FLAG_TOKENS as T, flagSheetStyle, helperStyle, stackStyle } from './flagModel';
import { readFlagTrailQuery, stripFlagTrailQuery } from './flagTrailQuery';

/**
 * The Flag it sheet, mounted once in the scene chrome beside the Phil dock
 * (FLAG_IT_PROGRAM.md, frames A to C). Listens on the bus, collects the
 * evidence the moment a door opens (so the failed calls are the ones that led
 * here) and raises the shared GlassSheet on the Modal contract: labelled,
 * focus-trapped, Escape closes, min(420px, 92vw). The organization comes from
 * the frame and the reporter is the signed-in user; with no organization the
 * sheet still opens and says so, with Send disabled.
 *
 * Your flags (`FlagTrailPane`, frames D to F) is rendered here too, so the
 * chrome mounts one element and both sheets read the same organization. The
 * pane is a child, so its subscription is live before this host's effects run
 * and the email's door below is never dispatched to nobody.
 */
export interface FlagItHostProps {
  nonprofitId: string | null | undefined;
}

/**
 * The email's door. The reporter email links to
 * /dashboard?flags=<id>&answer=fixed|still and DashboardRedirect forwards the
 * search onto /dashboard/<org>; this is the one reader. A flag id in the URL
 * opens Your flags once, then the two keys leave the URL through the router
 * (replace, never push) so a refresh does not reopen it. Through the router
 * and not history.replaceState, because the tab hooks rebuild the search from
 * the router's own copy on every tab change and would write the keys back.
 * The answer is read and not yet handed on: the pane's open event carries no
 * detail today, so the scroll-to and the pre-selected word are the pane's to
 * add. Nothing here writes: a link never closes or reopens a flag.
 */
function useFlagTrailDoor(): void {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  // Keyed on the flag id, not a boolean: a second email link opened later in
  // the same tab names a different flag and must open the pane again, while
  // the rewrite of one link's own URL must not open it twice.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    const { flagId } = readFlagTrailQuery(search);
    if (!flagId) return;
    navigate({ pathname, search: stripFlagTrailQuery(search), hash }, { replace: true });
    if (openedFor.current === flagId) return;
    openedFor.current = flagId;
    openFlagTrail();
  }, [pathname, search, hash, navigate]);
}

export function FlagItHost({ nonprofitId }: FlagItHostProps): JSX.Element {
  // AuthContext is created untyped; the cast names the one field read here.
  const session = useAuthSession() as { user?: { id?: string } | null } | null;
  const [draft, setDraft] = useState<
    ({ evidence: FlagEvidence } & Pick<FlagItDetail, 'suggestedLine' | 'suggestedSeverity'>) | null
  >(null);

  useEffect(
    () =>
      subscribeFlagIt((detail) =>
        setDraft({
          evidence: collectEvidence(detail.evidence),
          suggestedLine: detail.suggestedLine,
          suggestedSeverity: detail.suggestedSeverity,
        }),
      ),
    [],
  );
  // Your flags replaces the send receipt. Leaving the receipt open paints its
  // grey line through the list, because the sheet glass is translucent.
  useEffect(() => subscribeFlagTrail(() => setDraft(null)), []);
  useFlagTrailDoor();

  const close = () => setDraft(null);
  return (
    <>
      <FlagTrailPane nonprofitId={nonprofitId} />
      {draft ? (
        <GlassSheet
          open
          onClose={close}
          aria-label="Flag it"
          data-testid="flag-it-sheet"
          layer="workspaceDialog"
          style={flagSheetStyle}
        >
          <div style={{ ...stackStyle, padding: '1.1rem' }}>
            <div>
              <h3
                style={{
                  margin: 0,
                  fontSize: typography.xl,
                  fontWeight: typography.bold,
                  color: T.ink,
                }}
              >
                Flag it
              </h3>
              <p style={{ ...helperStyle, marginTop: '0.2rem' }}>
                Something off, or something you wish existed.
              </p>
            </div>
            <FlagItForm
              nonprofitId={nonprofitId || null}
              reporterId={session?.user?.id ?? null}
              evidence={draft.evidence}
              initialLine={draft.suggestedLine}
              initialSeverity={draft.suggestedSeverity}
              onCancel={close}
            />
          </div>
        </GlassSheet>
      ) : null}
    </>
  );
}
