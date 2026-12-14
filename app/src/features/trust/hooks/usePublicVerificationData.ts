import { useEffect, useState } from 'react';
import { verificationPublicApi } from '@api/domains/verificationPublic';
import type {
  NonprofitEinStub,
  NonprofitTrustSignalsRow,
  VerificationAttestationRow,
  VerificationSigningKeyRow,
} from '@api/domains/verificationPublic';
import { normalizeEinDigits, formatEinDisplay } from '../utils/normalizeEin';

export type PublicVerificationState = {
  loading: boolean;
  error: string | null;
  einNorm: string | null;
  einDisplay: string | null;
  attestations: VerificationAttestationRow[];
  signingKey: VerificationSigningKeyRow | null;
  nonprofitStub: NonprofitEinStub | null;
  trustSummary: NonprofitTrustSignalsRow | null;
};

const initial: PublicVerificationState = {
  loading: true,
  error: null,
  einNorm: null,
  einDisplay: null,
  attestations: [],
  signingKey: null,
  nonprofitStub: null,
  trustSummary: null,
};

export function usePublicVerificationData(einParam: string | undefined) {
  const [state, setState] = useState<PublicVerificationState>(initial);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const einNorm = normalizeEinDigits(einParam ?? '');
      if (!einNorm) {
        setState({
          ...initial,
          loading: false,
          error: 'Enter a valid 9-digit Employer Identification Number (EIN).',
        });
        return;
      }

      setState((s) => ({
        ...s,
        loading: true,
        error: null,
        einNorm,
        einDisplay: formatEinDisplay(einNorm),
      }));

      const [attRes, keyRes, npRes, trustRes] = await Promise.all([
        verificationPublicApi.listActiveAttestationsByEinNorm(einNorm),
        verificationPublicApi.getActiveSigningKey(),
        verificationPublicApi.getNonprofitStubByEinNorm(einNorm),
        verificationPublicApi.getTrustSignalsByEinNorm(einNorm),
      ]);

      if (cancelled) return;

      const err =
        attRes.error?.message ||
        keyRes.error?.message ||
        npRes.error?.message ||
        trustRes.error?.message ||
        null;

      if (err) {
        setState({
          ...initial,
          loading: false,
          error: err,
          einNorm,
          einDisplay: formatEinDisplay(einNorm),
        });
        return;
      }

      setState({
        loading: false,
        error: null,
        einNorm,
        einDisplay: formatEinDisplay(einNorm),
        attestations: attRes.data ?? [],
        signingKey: keyRes.data,
        nonprofitStub: npRes.data,
        trustSummary: trustRes.data,
      });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [einParam]);

  return state;
}
