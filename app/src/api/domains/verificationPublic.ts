import type { Json } from '@/types/supabase';
import api from '@api/client';
import { queryNonprofitPublicFirst } from './nonprofitPublicColumns';

export type VerificationAttestationRow = {
  id: string;
  claim_type: string;
  claim_value: Json;
  source: string;
  source_version: string | null;
  source_url: string | null;
  checked_at: string;
  expires_at: string | null;
  signature: string;
  signing_key_id: string;
};

export type VerificationSigningKeyRow = {
  id: string;
  algorithm: string;
  public_key: string;
  created_at: string;
};

export type NonprofitTrustSignalsRow = {
  trust_tier: number;
  facets: Json;
  computed_at: string;
  ein_norm: string;
};

export type NonprofitEinStub = {
  id: string;
  name: string | null;
  logo_url: string | null;
  ein: string | null;
};

/**
 * The IRS Business Master File fields the compliance engine reads (CMP-1,
 * CMP-3), keyed as the IRS extract names them so `bmfFactsFromPayload` reads
 * this and the Edge `nonprofits_bmf_raw.payload` the same way.
 */
export type IrsFilingFactsPayload = {
  ACCT_PD: string | null;
  FILING_REQ_CD: string | null;
  PF_FILING_REQ_CD: string | null;
};

type IrsFilingFactsRow = {
  acct_pd: string | null;
  filing_req_cd: string | null;
  pf_filing_req_cd: string | null;
};

export const verificationPublicApi = {
  listActiveAttestationsByEinNorm: (einNorm: string) =>
    api.query('verification_attestations', (q) =>
      q
        .select(
          'id, claim_type, claim_value, source, source_version, source_url, checked_at, expires_at, signature, signing_key_id',
        )
        .eq('ein_norm', einNorm)
        .eq('status', 'active')
        .order('claim_type', { ascending: true }),
    ) as Promise<{ data: VerificationAttestationRow[] | null; error: Error | null }>,

  getActiveSigningKey: () =>
    api.query('verification_signing_keys', (q) =>
      q
        .select('id, algorithm, public_key, created_at')
        .eq('status', 'active')
        .limit(1)
        .maybeSingle(),
    ) as Promise<{ data: VerificationSigningKeyRow | null; error: Error | null }>,

  // Projection first, base table second: an EIN may belong to an org still in
  // pending_review, which the view (active only) does not list.
  getNonprofitStubByEinNorm: (einNorm: string) =>
    queryNonprofitPublicFirst((q) =>
      q.select('id, name, logo_url, ein').eq('ein_norm', einNorm).limit(1).maybeSingle(),
    ) as Promise<{ data: NonprofitEinStub | null; error: Error | null }>,

  getTrustSignalsByEinNorm: async (einNorm: string) => {
    const r = await api.query('nonprofit_trust_signals', (q) =>
      q.select('trust_tier, facets, computed_at, ein_norm').eq('ein_norm', einNorm).limit(1),
    );
    const rows = r.data as NonprofitTrustSignalsRow[] | null | undefined;
    return {
      data: Array.isArray(rows) && rows[0] ? rows[0] : null,
      error: r.error as Error | null,
    };
  },

  /**
   * The organization's newest IRS BMF filing facts, through the
   * `get_nonprofit_irs_filing_facts` RPC (the table itself is closed to the
   * browser). `data: null` with no error means the org has no BMF row; an
   * error means the read failed. Both reach the engine as "no IRS record".
   */
  getIrsFilingFacts: async (
    nonprofitId: string,
  ): Promise<{ data: IrsFilingFactsPayload | null; error: Error | null }> => {
    const r = await api.rpc('get_nonprofit_irs_filing_facts', { p_nonprofit_id: nonprofitId });
    if (r.error) {
      return {
        data: null,
        error: r.error instanceof Error ? r.error : new Error('IRS filing facts unavailable'),
      };
    }
    const rows = r.data as IrsFilingFactsRow[] | null | undefined;
    const row = Array.isArray(rows) ? rows[0] : undefined;
    if (!row) return { data: null, error: null };
    return {
      data: {
        ACCT_PD: row.acct_pd ?? null,
        FILING_REQ_CD: row.filing_req_cd ?? null,
        PF_FILING_REQ_CD: row.pf_filing_req_cd ?? null,
      },
      error: null,
    };
  },
};
