import { useCallback, useEffect, useState } from 'react';
import {
  listDonationSoftCredits,
  listDonorHouseholdMembers,
  listDonorHouseholds,
  type DonationSoftCredit,
  type DonorHousehold,
  type DonorHouseholdMember,
} from '@api';

/**
 * Load one org's households, membership, and soft credits.
 *
 * LAZY BY DESIGN. `enabled` is the Directory's grouping toggle. Grouping is off
 * by default, and the ungrouped directory needs none of this, so nothing is
 * fetched until someone asks to group. Once loaded, the data is kept: toggling
 * back and forth does not re-fetch.
 *
 * ERRORS ARE SURFACED, NOT SWALLOWED. Every `@api` call in this repo resolves
 * with `{ data, error }` and NEVER throws, so a bare `await` reports success on
 * a rejected read. Each call below destructures `error` and the first one that
 * fails becomes the surface's error state.
 */
export interface DonorHouseholdsState {
  households: DonorHousehold[];
  members: DonorHouseholdMember[];
  softCredits: DonationSoftCredit[];
  loading: boolean;
  /** Null when the last load succeeded. Shown in the surface, never logged away. */
  error: string | null;
  reload: () => Promise<void>;
}

export function useDonorHouseholds(
  nonprofitId: string | undefined,
  enabled: boolean,
): DonorHouseholdsState {
  const [households, setHouseholds] = useState<DonorHousehold[]>([]);
  const [members, setMembers] = useState<DonorHouseholdMember[]>([]);
  const [softCredits, setSoftCredits] = useState<DonationSoftCredit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedOrg, setLoadedOrg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    setError(null);
    const [householdsRes, membersRes, creditsRes] = await Promise.all([
      listDonorHouseholds(nonprofitId),
      listDonorHouseholdMembers(nonprofitId),
      listDonationSoftCredits(nonprofitId),
    ]);
    const failure = householdsRes.error || membersRes.error || creditsRes.error;
    if (failure) {
      setError(failure.message || 'Could not load households.');
    } else {
      setHouseholds(householdsRes.data);
      setMembers(membersRes.data);
      setSoftCredits(creditsRes.data);
      setLoadedOrg(nonprofitId);
    }
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    if (!enabled || !nonprofitId || loadedOrg === nonprofitId) return;
    void reload();
  }, [enabled, nonprofitId, loadedOrg, reload]);

  return { households, members, softCredits, loading, error, reload };
}
