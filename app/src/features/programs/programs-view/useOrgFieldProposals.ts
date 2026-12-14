import { useEffect, useState } from 'react';
import { fieldProposalReviewApi, type FieldProposal } from '@api';

export interface OrgFieldProposalsState {
  proposals: FieldProposal[];
  loading: boolean;
  error: string | null;
}

/**
 * The org-level pending field-proposal queue. The same read
 * `fieldProposalReviewApi.listPending` serves in the program workspace
 * (`useProgramFieldQueue`), lifted here so the Programs directory's
 * "Needs you" row reflects real intake counts instead of a static figure.
 *
 * Server-side and org-scoped: the same membership check that guards accepting
 * guards the list. `@api` contract: invoke never throws; callers destructure
 * `error`.
 */
export function useOrgFieldProposals(nonprofitId: string | undefined): OrgFieldProposalsState {
  const [proposals, setProposals] = useState<FieldProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!nonprofitId) {
      setProposals([]);
      setLoading(false);
      setError(null);
      return () => {};
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const res = await fieldProposalReviewApi.listPending(nonprofitId);
      if (cancelled) return;
      if (res.error) {
        setError(res.error.message || 'Field reports could not be loaded.');
        setProposals([]);
      } else {
        const payload = (res.data ?? {}) as { proposals?: FieldProposal[] };
        setProposals(Array.isArray(payload.proposals) ? payload.proposals : []);
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  return { proposals, loading, error };
}
