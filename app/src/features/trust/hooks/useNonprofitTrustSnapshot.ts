import { useEffect, useState } from 'react';
import { verificationPublicApi } from '@api/domains/verificationPublic';
import { normalizeEinDigits } from '../utils/normalizeEin';

export type TrustSnapshot = {
  trust_tier: number;
  computed_at: string;
  ein_norm: string;
};

/** Loads `nonprofit_trust_signals` by normalized EIN — avoids fragile PostgREST embeds on nonprofit fetch. */
export function useNonprofitTrustSnapshot(rawEin: string | null | undefined): TrustSnapshot | null {
  const [snap, setSnap] = useState<TrustSnapshot | null>(null);
  const ein = normalizeEinDigits(rawEin ?? null);

  useEffect(() => {
    let cancelled = false;
    if (!ein) {
      setSnap(null);
      return () => {
        cancelled = true;
      };
    }
    void verificationPublicApi.getTrustSignalsByEinNorm(ein).then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data) {
        setSnap(null);
        return;
      }
      setSnap({
        trust_tier: data.trust_tier,
        computed_at: data.computed_at,
        ein_norm: data.ein_norm,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ein]);

  return snap;
}
