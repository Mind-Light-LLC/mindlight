/**
 * useGrantSectionApprove: approve a grant section, then capture it (Wave 4).
 *
 * Wraps the Wave 2 approve path (grantsApi.approveSectionDraft, which sets
 * approved_by/approved_at) and, on success, fires a fire-and-forget capture of
 * the approved answer into the knowledge base (grant-kb-capture) so the next
 * grant can prefill from it.
 *
 * Non-negotiable: capture must NEVER block or fail the approve. Capture errors
 * are swallowed and logged; the approve result is always returned. Data access
 * is via @api barrels only.
 */

import { useCallback } from 'react';
import { grantsApi, grantKbApi } from '@api';
import { useAuth } from '@contexts/AuthContext';

export interface ApproveSectionResult {
  data: { id: string } | null;
  error: unknown;
}

export interface UseGrantSectionApproveResult {
  approveSection: (sectionId: string) => Promise<ApproveSectionResult>;
}

/** Fire-and-forget capture: swallow + log any failure, never throw. */
function fireCapture(sectionId: string): void {
  void grantKbApi
    .captureApprovedSection({ sectionId })
    .then((res) => {
      if (res?.error) {
        console.warn('[grants] past-answer capture failed (non-blocking):', res.error);
      }
    })
    .catch((err) => {
      console.warn('[grants] past-answer capture threw (non-blocking):', err);
    });
}

export function useGrantSectionApprove(): UseGrantSectionApproveResult {
  const { user } = useAuth() as { user: { id?: string } | null };

  const approveSection = useCallback(
    async (sectionId: string): Promise<ApproveSectionResult> => {
      const userId = user?.id ?? '';
      const result = (await grantsApi.approveSectionDraft(sectionId, userId)) as
        ApproveSectionResult | null | undefined;

      if (!result || (!result.error && !result.data)) {
        return {
          data: null,
          error: new Error('Section approval affected no rows'),
        };
      }

      // Only attempt capture when the approve itself succeeded and updated a row.
      if (!result.error && Boolean(result.data)) {
        fireCapture(sectionId);
      }

      return result;
    },
    [user?.id],
  );

  return { approveSection };
}
