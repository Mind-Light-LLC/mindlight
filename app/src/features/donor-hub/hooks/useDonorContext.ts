import { useEffect, useRef, useState } from 'react';
import { financialsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import {
  profileGrantsDonorContext,
  resolveDonorContextState,
  resolveNonDonorRedirect,
} from '@lib/auth/donorContext';
import type { ProfileLike } from '@lib/auth/personaNavigation';

/** Minimal chain shape for the @api query-builder callback (no `any`). */
interface DonorProbeChain {
  select: (columns: string) => DonorProbeChain;
  eq: (column: string, value: string) => DonorProbeChain;
  limit: (count: number) => DonorProbeChain;
}

export interface DonorContextResult {
  status: 'loading' | 'donor' | 'none';
  /** Where to send signed-in users without donor context. */
  redirectPath: string;
}

/**
 * Resolves whether the signed-in identity holds a donor context. Profile
 * signals (user_type / account_intent of 'donor') resolve synchronously with
 * no query; otherwise a one-row existence probe checks for a completed
 * donation. Probe errors resolve to 'none' (fail closed, no crash).
 */
export function useDonorContext(): DonorContextResult {
  const { user, loading } = useAuth() as { user: { id: string } | null; loading: boolean };
  const { profile, profileLoading } = useProfile() as {
    profile: ProfileLike;
    profileLoading: boolean;
  };

  const profileGranted = profileGrantsDonorContext(profile);
  const [hasCompletedDonation, setHasCompletedDonation] = useState<boolean | null>(null);
  const probedForUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user?.id || loading || profileLoading || profileGranted) return undefined;
    if (probedForUserRef.current === user.id) return undefined;
    probedForUserRef.current = user.id;
    const userId = user.id;
    let cancelled = false;

    const probe = async () => {
      try {
        const { data, error } = await financialsApi.queryDonations((q: DonorProbeChain) =>
          q.select('id').eq('profile_id', userId).eq('status', 'completed').limit(1),
        );
        if (!cancelled) setHasCompletedDonation(!error && (data?.length ?? 0) > 0);
      } catch {
        if (!cancelled) setHasCompletedDonation(false);
      }
    };

    void probe();
    return () => {
      cancelled = true;
    };
  }, [user?.id, loading, profileLoading, profileGranted]);

  const redirectPath = resolveNonDonorRedirect(profile);

  if (loading || (user && profileLoading)) {
    return { status: 'loading', redirectPath };
  }
  if (!user) {
    return { status: 'none', redirectPath };
  }

  const state = resolveDonorContextState({ user, profile, hasCompletedDonation });
  return { status: state === 'unknown' ? 'loading' : state, redirectPath };
}
