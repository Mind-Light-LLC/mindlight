import type { PhilEvidenceCitation, PhilEvidenceTrace } from './philEvidenceTypes.ts';
import type {
  PhilEvidenceBundle,
  PhilJobEvaluation,
  PhilJobId,
  PhilPack,
  PhilRoutingDecision,
  PhilToolTraceEntry,
} from './philPolicyEngine.types.ts';

const normalizeText = (value: unknown) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ');

const dedupeStrings = (values: Array<string | null | undefined>) => [
  ...new Set(values.map((value) => normalizeText(value)).filter(Boolean)),
];

export const buildPhilEvidenceBundle = ({
  claims = [],
  citations = [],
  researchTrace = [],
}: {
  claims?: string[];
  citations?: PhilEvidenceCitation[];
  researchTrace?: PhilEvidenceTrace[];
}): PhilEvidenceBundle => {
  const normalizedClaims = dedupeStrings(claims).slice(0, 8);
  const uniqueCitations = citations.filter(
    (citation, index, collection) =>
      collection.findIndex((candidate) => candidate.id === citation.id) === index,
  );
  const officialCount = uniqueCitations.filter(
    (citation) => citation.sourceClass === 'official',
  ).length;
  const groundedOnly =
    uniqueCitations.length > 0 &&
    uniqueCitations.every((citation) => citation.sourceClass === 'grounded_fallback');
  const confidence =
    uniqueCitations.length === 0 ? 0.25 : officialCount > 0 ? 0.9 : groundedOnly ? 0.45 : 0.7;

  return {
    claims: normalizedClaims,
    citations: uniqueCitations.slice(0, 8),
    freshness: uniqueCitations[0]?.freshness || null,
    confidence,
    sourceTrace: researchTrace.slice(0, 8),
    provisional: groundedOnly,
  };
};

export const buildPhilJobEvaluation = ({
  jobId,
  hasOfficialEvidence,
  hasCapacitySignal,
  blockers = [],
  missingEvidence = [],
  hasFallbackOnlyEvidence = false,
  hasDraftAction = false,
  verifiedMetricCount = 0,
  decisionStatus,
  grantDraftStarterPack = false,
}: {
  jobId: PhilJobId;
  hasOfficialEvidence: boolean;
  hasCapacitySignal: boolean;
  blockers?: string[];
  missingEvidence?: string[];
  hasFallbackOnlyEvidence?: boolean;
  hasDraftAction?: boolean;
  verifiedMetricCount?: number;
  decisionStatus?: string | null;
  /** Grant draft workflow returned a versioned structure pack (starter semantics). */
  grantDraftStarterPack?: boolean;
}): PhilJobEvaluation => {
  const normalizedBlockers = dedupeStrings(blockers);
  const normalizedMissing = dedupeStrings(missingEvidence);

  if (jobId === 'grant_pursuit_decision') {
    const safeDecisionStatus =
      decisionStatus === 'pursue' ||
      decisionStatus === 'monitor' ||
      decisionStatus === 'pass' ||
      decisionStatus === 'insufficient_verified_data'
        ? decisionStatus
        : 'insufficient_verified_data';

    const mustDowngrade =
      safeDecisionStatus === 'pursue' && (!hasOfficialEvidence || !hasCapacitySignal);
    return {
      status: mustDowngrade ? 'insufficient_verified_data' : safeDecisionStatus,
      score: mustDowngrade
        ? 0.3
        : safeDecisionStatus === 'pursue'
          ? 0.92
          : safeDecisionStatus === 'monitor'
            ? 0.68
            : safeDecisionStatus === 'pass'
              ? 0.8
              : 0.35,
      blockers: mustDowngrade
        ? dedupeStrings([
            ...normalizedBlockers,
            !hasOfficialEvidence ? 'Official grant evidence is missing.' : null,
            !hasCapacitySignal ? 'Verified capacity signal is missing.' : null,
          ])
        : normalizedBlockers,
      missingEvidence: dedupeStrings([
        ...normalizedMissing,
        !hasOfficialEvidence ? 'Official deadline and source evidence' : null,
        !hasCapacitySignal ? 'Capacity signal from grants, donors, or finance data' : null,
      ]),
      recommendedNextState:
        mustDowngrade || safeDecisionStatus === 'insufficient_verified_data'
          ? 'collect_more_verified_data'
          : safeDecisionStatus === 'pursue'
            ? 'draft_for_approval'
            : safeDecisionStatus === 'monitor'
              ? 'monitor_only'
              : 'do_not_pursue',
    };
  }

  if (jobId === 'grant_draft_builder') {
    if (grantDraftStarterPack) {
      return {
        status: 'provisional',
        score: 0.82,
        blockers: normalizedBlockers.slice(0, 3),
        missingEvidence: dedupeStrings([
          !hasOfficialEvidence
            ? 'Optional: link the official NOFO or source URL to tighten requirement alignment.'
            : null,
        ]),
        recommendedNextState: 'refine_in_grant_workspace',
      };
    }
    const ready = normalizedMissing.length === 0 && hasOfficialEvidence;
    return {
      status: ready ? 'ready_for_approval' : 'needs_verified_inputs',
      score: ready ? 0.86 : 0.44,
      blockers: normalizedBlockers,
      missingEvidence: dedupeStrings([
        ...normalizedMissing,
        !hasOfficialEvidence ? 'Official grant requirements or source page' : null,
      ]),
      recommendedNextState:
        ready && hasDraftAction ? 'route_draft_for_approval' : 'collect_missing_inputs',
    };
  }

  if (jobId === 'campaign_launch') {
    const ready = normalizedMissing.length === 0 && hasDraftAction;
    return {
      status: ready ? 'ready_for_approval' : 'needs_verified_inputs',
      score: ready ? 0.88 : 0.52,
      blockers: normalizedBlockers,
      missingEvidence: normalizedMissing,
      recommendedNextState: ready
        ? 'route_campaign_packet_for_approval'
        : 'map_campaign_approval_route',
    };
  }

  if (jobId === 'event_creation') {
    const ready = normalizedMissing.length === 0 && normalizedBlockers.length === 0;
    return {
      status: ready ? 'ready_for_approval' : 'provisional',
      score: ready ? 0.84 : 0.52,
      blockers: normalizedBlockers,
      missingEvidence: normalizedMissing,
      recommendedNextState: ready ? 'route_event_draft_for_approval' : 'collect_event_details',
    };
  }

  if (jobId === 'program_creation') {
    const ready = normalizedMissing.length === 0 && normalizedBlockers.length === 0;
    return {
      status: ready ? 'ready_for_approval' : 'needs_verified_inputs',
      score: ready ? 0.86 : 0.48,
      blockers: normalizedBlockers,
      missingEvidence: normalizedMissing,
      recommendedNextState: ready ? 'route_program_spec_for_approval' : 'collect_program_details',
    };
  }

  if (jobId === 'funder_brief') {
    return {
      status: hasFallbackOnlyEvidence ? 'provisional' : 'completed',
      score: hasFallbackOnlyEvidence ? 0.54 : 0.82,
      blockers: normalizedBlockers,
      missingEvidence: normalizedMissing,
      recommendedNextState: hasFallbackOnlyEvidence ? 'verify_with_official_source' : 'share_brief',
    };
  }

  if (jobId === 'analyze_grant_eligibility') {
    return {
      status: hasOfficialEvidence ? 'completed' : 'provisional',
      score: hasOfficialEvidence ? 0.88 : 0.58,
      blockers: normalizedBlockers,
      missingEvidence: dedupeStrings([
        ...normalizedMissing,
        !hasOfficialEvidence ? 'Official NOFO URL or PDF for full requirement coverage' : null,
      ]),
      recommendedNextState: hasOfficialEvidence ? 'proceed_or_stop' : 'attach_official_nofo',
    };
  }

  return {
    status: normalizedMissing.length > 0 ? 'provisional' : 'completed',
    score: normalizedMissing.length > 0 ? 0.58 : Math.min(0.94, 0.55 + verifiedMetricCount * 0.06),
    blockers: normalizedBlockers,
    missingEvidence: normalizedMissing,
    recommendedNextState: normalizedMissing.length > 0 ? 'fill_data_gaps' : 'route_ranked_actions',
  };
};

export const buildPhilToolTrace = ({
  plan,
  loadedPacks = [],
  dataSourceCount = 0,
  researchTrace = [],
}: {
  plan: PhilRoutingDecision;
  loadedPacks?: PhilPack[];
  dataSourceCount?: number;
  researchTrace?: PhilEvidenceTrace[];
}): PhilToolTraceEntry[] => {
  const policyTrace: PhilToolTraceEntry[] = [
    {
      toolId: 'policy.job_router',
      label: 'Job-specific policy router',
      pack: 'policy',
      status: 'used',
      reason: plan.jobId
        ? `Resolved ${plan.jobLabel} before keyword fallback.`
        : 'Used keyword routing fallback because no named job matched.',
      sourceCount: loadedPacks.length,
      confidence: plan.jobId ? 0.95 : 0.62,
    },
  ];

  const snapshotTrace = loadedPacks.map((pack) => ({
    toolId: `snapshot.${pack}`,
    label: `${pack} snapshot`,
    pack,
    status: 'used' as const,
    reason: `Loaded verified ${pack} data for the routed job.`,
    sourceCount: dataSourceCount,
    confidence: 0.84,
  }));

  const researchToolTrace = researchTrace.map((trace) => ({
    toolId: trace.toolId,
    label: trace.toolId.replace(/_/g, ' '),
    pack: 'research' as const,
    status: trace.citationsFound > 0 ? ('used' as const) : ('skipped' as const),
    reason: trace.reason,
    sourceCount: trace.citationsFound,
    confidence: trace.confidence,
  }));

  return [...policyTrace, ...snapshotTrace, ...researchToolTrace].slice(0, 12);
};
