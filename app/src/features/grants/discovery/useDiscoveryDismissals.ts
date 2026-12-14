import { useCallback, useEffect, useMemo, useState } from 'react';
import { grantDiscoveryDismissalsApi } from '@api';
import {
  scopeForReason,
  type DismissalReason,
  type FeedbackReason,
} from './discoveryFeedbackModel';

/**
 * Dismissal state for the discovery board: what this org has already suppressed,
 * and the two writes that change it.
 *
 * SUPPRESSION IS INDEPENDENT OF LEARNING. Whatever is eventually done with these
 * labels, a dismissal that reappears on the next scan is a broken promise on its
 * own terms. So the suppression set is maintained locally the moment a write
 * succeeds, rather than waiting for a refetch.
 *
 * SCOPE IS NEVER ACCEPTED FROM THE UI. It is derived here from the reason, and
 * the table carries the matching CHECK. A caller that could choose its own scope
 * could promote a preference into a claim about the world.
 *
 * A failed read resolves to "suppress nothing" rather than hiding the board:
 * showing a grant they dismissed is visible and recoverable, while a blank shelf
 * on a transient auth blip is neither.
 */

export interface UseDiscoveryDismissalsResult {
  /** Opportunity URLs this org has dismissed. Empty while loading or signed out. */
  dismissedUrls: ReadonlySet<string>;
  /** URLs corrected this session, so a row can acknowledge without a refetch. */
  correctedUrls: ReadonlySet<string>;
  /** The URL of a write in flight, or null. */
  pendingUrl: string | null;
  /** Set when the last write failed. Never silently swallowed. */
  error: string | null;
  dismiss: (input: {
    opportunityUrl: string;
    reason: DismissalReason;
    title?: string;
    funderName?: string;
    citedUrl?: string | null;
  }) => Promise<boolean>;
  /** "We are eligible" on a ruled-out row: the false-negative channel. */
  correctExclusion: (input: {
    opportunityUrl: string;
    title?: string;
    funderName?: string;
    citedUrl?: string | null;
  }) => Promise<boolean>;
}

export function useDiscoveryDismissals(nonprofitId: string | null): UseDiscoveryDismissalsResult {
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [corrected, setCorrected] = useState<Set<string>>(() => new Set());
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const org = nonprofitId?.trim() ?? '';

  useEffect(() => {
    let active = true;
    if (org.length === 0) {
      setDismissed(new Set());
      return () => {
        active = false;
      };
    }
    void grantDiscoveryDismissalsApi
      .listDismissals(org)
      .then(({ data }) => {
        if (!active) return;
        setDismissed(new Set(data.map((row) => row.opportunityUrl)));
      })
      .catch(() => {
        // Suppress nothing rather than hide everything. See the module note.
        if (active) setDismissed(new Set());
      });
    return () => {
      active = false;
    };
  }, [org]);

  const write = useCallback(
    async (
      opportunityUrl: string,
      reason: FeedbackReason,
      meta: { title?: string; funderName?: string; citedUrl?: string | null },
    ): Promise<boolean> => {
      if (org.length === 0 || opportunityUrl.length === 0) return false;
      setPendingUrl(opportunityUrl);
      setError(null);
      const { error: writeError } = await grantDiscoveryDismissalsApi.recordDismissal(
        {
          nonprofitId: org,
          opportunityUrl,
          reason,
          title: meta.title,
          funderName: meta.funderName,
          citedUrl: meta.citedUrl ?? null,
        },
        scopeForReason(reason),
      );
      setPendingUrl(null);
      if (writeError) {
        setError(writeError.message);
        return false;
      }
      return true;
    },
    [org],
  );

  const dismiss = useCallback<UseDiscoveryDismissalsResult['dismiss']>(
    async (input) => {
      const ok = await write(input.opportunityUrl, input.reason, input);
      if (ok) {
        setDismissed((prev) => new Set(prev).add(input.opportunityUrl));
      }
      return ok;
    },
    [write],
  );

  const correctExclusion = useCallback<UseDiscoveryDismissalsResult['correctExclusion']>(
    async (input) => {
      // A correction on a ruled-out row is the same typed label as the strongest
      // dismissal reason, pointed the other way: the org is asserting eligibility
      // against a page we can re-read. It is the only global-scope write there is.
      const ok = await write(input.opportunityUrl, 'wrongly_excluded', input);
      if (ok) {
        setCorrected((prev) => new Set(prev).add(input.opportunityUrl));
      }
      return ok;
    },
    [write],
  );

  return useMemo(
    () => ({
      dismissedUrls: dismissed,
      correctedUrls: corrected,
      pendingUrl,
      error,
      dismiss,
      correctExclusion,
    }),
    [dismissed, corrected, pendingUrl, error, dismiss, correctExclusion],
  );
}
