/**
 * Runs the obligation engine against the organization's real records.
 *
 * Every source is fetched with `allSettled` and every failure degrades to null
 * for that source alone. That is not defensive habit, it is the point: null
 * reaches the engine as `unknown`, so a grants query that times out reports
 * "we could not check your award spending" instead of "your award spending is
 * fine". A compliance surface that goes green when a fetch fails is worse than
 * no surface, because it is confidently wrong about the one thing it exists to
 * say.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  financialsApi,
  grantAllocationsApi,
  grantsApi,
  teamApi,
  toolkitApi,
  verificationPublicApi,
} from '@api';
import type { IrsFilingFactsPayload } from '@api/domains/verificationPublic';
import {
  complianceAttestationsApi,
  type CompliancePolicyKind,
  type ComplianceAttestationRow,
} from '@api/domains/complianceAttestations';
import {
  evaluateFiling,
  evaluateFundClassification,
  evaluateGovernance,
  evaluateRestrictedFunds,
  summarize,
  type CompliancePosture,
} from '@mindlight/compliance';

import {
  toAllocationRows,
  toFilingInput,
  toFundRows,
  toGovernanceInput,
  toGrantRows,
  type Row,
} from './complianceInputs';

/** One source's rows, or null when we could not read it. */
type Sources = {
  board: Row[] | null;
  team: Row[] | null;
  funds: Row[] | null;
  grants: Row[] | null;
  allocations: Row[] | null;
  attestations: ComplianceAttestationRow[] | null;
};

const EMPTY: Sources = {
  board: null,
  team: null,
  funds: null,
  grants: null,
  allocations: null,
  attestations: null,
};

export type CompliancePostureState = {
  posture: CompliancePosture | null;
  loading: boolean;
  /** Sources that could not be read, named so the surface can say which. */
  unreadableSources: string[];
  refresh: () => void;
  /**
   * Records an answer to one Part VI policy question and refetches.
   *
   * Returns the error rather than throwing, because the caller owns the
   * acknowledgement door (DR-007) and needs to say which way the write went.
   */
  attest: (policy: CompliancePolicyKind) => Promise<{ error: Error | null }>;
  /** The policy an approval is currently in flight for, so the row can wait. */
  attesting: CompliancePolicyKind | null;
};

const rowsOf = (result: PromiseSettledResult<{ data?: unknown } | null>): Row[] | null => {
  if (result.status !== 'fulfilled') return null;
  const data = result.value?.data;
  return Array.isArray(data) ? (data as Row[]) : null;
};

/**
 * Evaluates every rule family and folds the result into one posture. Pure given
 * its inputs, and exported so a test can drive it without a network.
 *
 * `irs` is the organization's IRS BMF record, null when it has none or the
 * read failed. It is kept out of `sources` on purpose: a missing IRS record
 * does not leave a rule unchecked, it moves the fiscal year back to the
 * workspace setting, and the filing evidence names that fallback.
 */
export function buildPosture(
  nonprofit: Row | null | undefined,
  sources: Sources,
  asOf: Date,
  irs: IrsFilingFactsPayload | null = null,
): CompliancePosture {
  return summarize(
    [
      ...evaluateFiling(toFilingInput(nonprofit, null, asOf, irs)),
      ...evaluateGovernance(
        toGovernanceInput(sources.board, sources.team, sources.attestations, asOf),
      ),
      ...evaluateRestrictedFunds({
        grants: toGrantRows(sources.grants),
        allocations: toAllocationRows(sources.allocations),
        asOf,
      }),
      ...evaluateFundClassification({ funds: toFundRows(sources.funds), asOf }),
    ],
    asOf,
  );
}

export function useCompliancePosture(
  nonprofit: Row | null | undefined,
  actor?: { userId: string | null; displayName: string | null },
): CompliancePostureState {
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : null;
  const [attesting, setAttesting] = useState<CompliancePolicyKind | null>(null);
  const [sources, setSources] = useState<Sources>(EMPTY);
  const [irs, setIrs] = useState<IrsFilingFactsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setSources(EMPTY);
      setIrs(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    void Promise.allSettled([
      toolkitApi.fetch('nonprofit_board', nonprofitId),
      teamApi.list(nonprofitId),
      financialsApi.listFunds(nonprofitId),
      grantsApi.list(nonprofitId),
      grantAllocationsApi.listForNonprofit(nonprofitId),
      complianceAttestationsApi.listCurrent(nonprofitId),
      verificationPublicApi.getIrsFilingFacts(nonprofitId),
    ]).then((results) => {
      if (cancelled) return;
      setIrs(results[6].status === 'fulfilled' ? results[6].value.data : null);
      setSources({
        board: rowsOf(results[0]),
        team: rowsOf(results[1]),
        funds: rowsOf(results[2]),
        grants: rowsOf(results[3]),
        allocations: rowsOf(results[4]),
        attestations:
          results[5].status === 'fulfilled' && !results[5].value.error
            ? results[5].value.data
            : null,
      });
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [nonprofitId, nonce]);

  /**
   * An approval is a leadership act attributed to a person, so it refuses
   * without a signed-in user rather than writing an anonymous row. The insert
   * policy would reject it anyway; failing here means the reader gets a
   * sentence instead of a database error.
   */
  const attest = useCallback(
    async (policy: CompliancePolicyKind): Promise<{ error: Error | null }> => {
      if (!nonprofitId || !actor?.userId) {
        return { error: new Error('You need to be signed in to confirm this.') };
      }
      setAttesting(policy);
      try {
        const { error } = await complianceAttestationsApi.attest({
          nonprofitId,
          userId: actor.userId,
          policy,
          attestedByName: actor.displayName || 'A teammate',
        });
        if (!error) refresh();
        return { error };
      } finally {
        setAttesting(null);
      }
    },
    [nonprofitId, actor?.userId, actor?.displayName, refresh],
  );

  const posture = useMemo(
    () => (nonprofitId ? buildPosture(nonprofit, sources, new Date(), irs) : null),
    [nonprofit, nonprofitId, sources, irs],
  );

  const unreadableSources = useMemo(
    () =>
      (Object.keys(sources) as Array<keyof Sources>).filter(
        (key) => sources[key] === null && !loading,
      ),
    [sources, loading],
  );

  return { posture, loading, unreadableSources, refresh, attest, attesting };
}
