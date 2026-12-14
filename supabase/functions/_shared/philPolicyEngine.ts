import type { PhilEvidenceTrace } from './philEvidenceTypes.ts';
import type { PhilResearchBackend } from './philResearchBackend.ts';
import { createGeminiGroundedResearchBackend } from './philResearchBackend.ts';
import { stableHashJson, writeAuditLog, type AuditLogStatus } from './auditLogWrite.ts';
import {
  PHIL_JOB_REGISTRY,
  PHIL_RESEARCH_TOOL_REGISTRY,
  PHIL_SKILL_REGISTRY,
} from './philPolicyEngine/registries.ts';

export {
  PHIL_JOB_REGISTRY,
  PHIL_RESEARCH_TOOL_REGISTRY,
  PHIL_SKILL_REGISTRY,
} from './philPolicyEngine/registries.ts';

export type {
  PhilEvidenceCitation,
  PhilEvidenceTrace,
  PhilSourceClass,
} from './philEvidenceTypes.ts';

export type * from './philPolicyEngine.types.ts';
import type {
  PhilJobId,
  PhilPack,
  PhilRoutingDecision,
  PhilJobEvaluation,
  PhilEvidenceBundle,
  PhilToolTraceEntry,
} from './philPolicyEngine.types.ts';
export {
  buildPhilEvidenceBundle,
  buildPhilJobEvaluation,
  buildPhilToolTrace,
} from './philPolicyEvaluation.ts';

type PromptMatchRule = {
  jobId: PhilJobId;
  matchers: RegExp[];
};

const normalizeText = (value: unknown) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ');

const dedupeStrings = (values: Array<string | null | undefined>) => [
  ...new Set(values.map((value) => normalizeText(value)).filter(Boolean)),
];

const PROMPT_MATCH_RULES: PromptMatchRule[] = [
  {
    jobId: 'campaign_launch',
    matchers: [
      /\b(campaign launch|launch (a|the) campaign|create (a|the) campaign|build (a|the) campaign)\b/i,
      /\b(draft a campaign|plan our campaign|spin up a campaign|set up a campaign)\b/i,
    ],
  },
  {
    jobId: 'grant_pursuit_decision',
    matchers: [
      /\b(grant pursuit decision|should we pursue|should we apply|pursue this grant|pass or pursue)\b/i,
      /\b(grant decision|grant fit|grant readiness)\b/i,
    ],
  },
  {
    jobId: 'grant_draft_builder',
    matchers: [
      /\b(grant draft builder|draft (the )?(grant|proposal|application)|build (a )?grant draft)\b/i,
      /\b(prepare (the )?grant narrative|write (the )?grant application)\b/i,
    ],
  },
  {
    jobId: 'analyze_grant_eligibility',
    matchers: [
      /\b(analyze grant eligibility|grant nofo eligibility|nofo eligibility|eligibility sniper)\b/i,
      /\b(parse (the )?nofo|read (the )?guidelines against (our|my) profile)\b/i,
    ],
  },
  {
    jobId: 'funder_brief',
    matchers: [
      /\b(funder brief|research (the )?funder|brief me on (the )?funder)\b/i,
      /\b(funder priorities|funder profile)\b/i,
    ],
  },
  {
    jobId: 'weekly_revenue_review',
    matchers: [
      /\b(weekly revenue review|30-day revenue plan|money in review)\b/i,
      /\b(rank grants|rank funders|highest-leverage revenue actions)\b/i,
    ],
  },
  {
    jobId: 'event_creation',
    matchers: [
      /\b(create (a|an|the) event|build (a|an|the) event|help me create (a|an|the) event)\b/i,
      /\b(plan (a|an|the) event|set up (a|an|the) event|organize (a|an|the) gala)\b/i,
      /\b(new event|event draft|create a gala)\b/i,
      /\b(host|throw|hold|run)\s+(a|an|the|my|our)?\s*(gala|fundraiser|benefit|auction|workshop|gala dinner)\b/i,
      /\b(schedule|book)\s+(a|an|the)?\s*(gala|fundraiser|event|workshop)\b/i,
      /\b(event)\s+(for|about|called|named)\b/i,
    ],
  },
  {
    jobId: 'program_creation',
    matchers: [
      /\b(create (a|an|the) program|build (a|an|the) program|start (a|an|the) program|launch (a|an|the) program)\b/i,
      /\b(new program|program draft|add a program|spin up a program)\b/i,
      /\b(design (a|an|the) program|plan (a|an|the) program|set up (a|an|the) program)\b/i,
      /\b(program)\s+(for|about|called|named|focused|serving)\b/i,
    ],
  },
];

export const getPhilJobDefinition = (jobId: string | null | undefined) =>
  jobId && jobId in PHIL_JOB_REGISTRY ? PHIL_JOB_REGISTRY[jobId as PhilJobId] : null;

export const resolvePhilJobId = ({
  prompt,
  sourceContext,
}: {
  prompt: string;
  sourceContext?: Record<string, unknown> | null;
}) => {
  const explicitJobId = normalizeText(sourceContext?.jobId);
  if (explicitJobId && explicitJobId in PHIL_JOB_REGISTRY) return explicitJobId as PhilJobId;
  if (normalizeText(sourceContext?.grantOpportunityId)) return 'grant_pursuit_decision';

  const matchedRule = PROMPT_MATCH_RULES.find((rule) =>
    rule.matchers.some((matcher) => matcher.test(prompt)),
  );
  return matchedRule?.jobId || null;
};

export const buildJobRoutingDecision = (jobId: PhilJobId): PhilRoutingDecision => {
  const job = PHIL_JOB_REGISTRY[jobId];
  return {
    jobId: job.id,
    jobLabel: job.label,
    primaryPack: job.pack,
    primaryCapability: job.defaultCapabilityKey,
    supportingPacks: job.supportingPacks,
    requiredCalculationPacks: dedupeStrings([job.pack, ...job.supportingPacks]) as PhilPack[],
    intent: job.intent,
    approvalMode: job.approvalPolicy,
    sourceMode: 'internal_only',
    allowedSkills: job.allowedSkills,
    allowedResearchTools: job.allowedResearchTools,
    routeReason: `Resolved to the ${job.label} policy because this request matches a named Phil job with a fixed evaluator and bounded tool set.`,
    routingReason: `Resolved to the ${job.label} policy because this request matches a named Phil job with a fixed evaluator and bounded tool set.`,
    evaluatorId: job.evaluatorId,
    researchPolicy: 'official_first',
    outputType: job.outputType,
    jobGoal: job.goal,
    outputInstruction: job.outputInstruction,
    researchEscalationReason: null,
  };
};

export const shouldEscalatePhilResearch = ({
  prompt,
  jobId,
  missingData,
  hasOfficialSource,
  sourceProbeStatus,
  sourceContext,
}: {
  prompt: string;
  jobId: PhilJobId | null;
  missingData: Array<{ message?: string; missingInputs?: string[] }>;
  hasOfficialSource: boolean;
  sourceProbeStatus?: string | null;
  sourceContext?: Record<string, unknown> | null;
}) => {
  if (!jobId) return { shouldEscalate: false, reason: null };
  if (jobId === 'campaign_launch') {
    return { shouldEscalate: false, reason: null };
  }
  if (jobId === 'grant_draft_builder') {
    return { shouldEscalate: false, reason: null };
  }
  if (jobId === 'analyze_grant_eligibility') {
    return { shouldEscalate: false, reason: null };
  }
  if (sourceContext?.forceResearch === true || sourceContext?.requirePublicEvidence === true) {
    return { shouldEscalate: true, reason: 'Explicit public-evidence request.' };
  }
  if (jobId === 'funder_brief') {
    return { shouldEscalate: true, reason: 'Funder briefs require public evidence.' };
  }
  if (!hasOfficialSource) {
    return { shouldEscalate: true, reason: 'Official grant or funder source is missing.' };
  }
  if (sourceProbeStatus && sourceProbeStatus !== 'passed') {
    return { shouldEscalate: true, reason: `Stored grant source probe is ${sourceProbeStatus}.` };
  }
  if (missingData.some((item) => /source|deadline|verified/i.test(normalizeText(item.message)))) {
    return { shouldEscalate: true, reason: 'Verified grant evidence is incomplete.' };
  }
  if (/\b(verify|validate|latest|current|today|official)\b/i.test(prompt)) {
    return { shouldEscalate: true, reason: 'Prompt asked for current or validated evidence.' };
  }
  return { shouldEscalate: false, reason: null };
};

export const runPhilGroundedResearch = async ({
  researchBackend,
  prompt,
  nonprofitName,
}: {
  researchBackend: PhilResearchBackend;
  prompt: string;
  nonprofitName?: string | null;
}) => researchBackend.runGroundedQuery({ prompt, nonprofitName });

/** @deprecated Prefer `runPhilGroundedResearch({ researchBackend })`. */
export const runPhilGroundedResearchWithGeminiKey = async (params: {
  geminiKey: string;
  prompt: string;
  nonprofitName?: string | null;
}) =>
  runPhilGroundedResearch({
    researchBackend: createGeminiGroundedResearchBackend(params.geminiKey),
    prompt: params.prompt,
    nonprofitName: params.nonprofitName,
  });

export const buildPhilRunMetadata = ({
  plan,
  evaluation,
  evidenceBundle,
  toolTrace,
  researchTrace,
}: {
  plan: PhilRoutingDecision;
  evaluation?: PhilJobEvaluation | null;
  evidenceBundle?: PhilEvidenceBundle | null;
  toolTrace?: PhilToolTraceEntry[];
  researchTrace?: PhilEvidenceTrace[];
}) => ({
  primaryPack: plan.primaryPack,
  jobId: plan.jobId,
  jobLabel: plan.jobLabel,
  sourceMode: plan.sourceMode,
  allowedSkills: plan.allowedSkills,
  allowedResearchTools: plan.allowedResearchTools,
  researchPolicy: plan.researchPolicy,
  researchEscalationReason: plan.researchEscalationReason,
  evaluation: evaluation || null,
  evidenceBundle: evidenceBundle || null,
  toolTrace: toolTrace || [],
  researchTrace: researchTrace || [],
});

// ─── AgentOps: recordDecision ──────────────────────────────────────────

/**
 * Discriminator for the Phil-runtime audit row's `action` verb. Reads as
 * `phil.<job_id>.<decision_kind>` (e.g. `phil.grant_pursuit_decision.pursue`)
 * so the GUI's existing `audit_logs.action` filters can split Phil rows
 * from manual ones with a prefix match.
 */
export type PhilDecisionKind =
  | 'pursue'
  | 'monitor'
  | 'pass'
  | 'ready_for_approval'
  | 'needs_verified_inputs'
  | 'completed'
  | 'provisional'
  | 'route'
  | 'tool_use'
  | 'evidence_collect'
  | 'envelope_emit';

export interface RecordDecisionInput {
  // deno-lint-ignore no-explicit-any
  client: any;
  nonprofitId?: string | null;
  actorId?: string | null;
  /** Resolved job id (when known). Used to compose the action verb. */
  jobId?: PhilJobId | null;
  /** Required: what kind of decision is being recorded. */
  decisionKind: PhilDecisionKind;
  /** Optional reason or note attached to the decision. */
  reason?: string | null;
  /** Optional structured input snapshot; hashed and stored. */
  inputs?: unknown;
  /** Optional structured output snapshot; hashed and stored. */
  outputs?: unknown;
  /** Optional pre-computed hashes (cheaper than re-hashing in the hot path). */
  inputsHash?: string | null;
  outputsHash?: string | null;
  /** Optional run id from `phil_assistant_runs`. */
  runId?: string | null;
  /** Optional override; defaults to `CLEARED` (Phil's standard tag). */
  status?: AuditLogStatus;
}

export interface RecordDecisionResult {
  /** Audit row id when the insert succeeded. */
  auditId: string | null;
  inputsHash: string;
  outputsHash: string;
  error: Error | null;
}

/**
 * Persist a Phil-runtime decision as a single `audit_logs` row.
 *
 * Direct-insert path per `PROGRESS.md` §"Audit-flagged adjustments" (Sprint
 * 1.4 rule): do NOT HTTP-hop to the `audit-logger` Edge function for every
 * Phil turn. The shared `auditLogWrite` helper writes the row in place using
 * the service-role client the caller already holds.
 *
 * Capture surface (yaml `1.4.agentops_capture`):
 *   - `nonprofit_id`  routed nonprofit (null when Phil is in admin/global mode)
 *   - `actor_id`      `auth.uid()` when known
 *   - `decision_kind` enum above
 *   - `inputs_hash`   sha-256 of the canonicalized inputs
 *   - `outputs_hash`  sha-256 of the canonicalized outputs
 *   - `reason`        optional free-text note
 *
 * Hashes are derived via `stableHashJson` so reorder-only payload changes
 * produce the same digest. Truncated to 16 hex chars in `metadata` to keep
 * the audit row small while still leaving enough entropy for dedupe.
 */
export const recordDecision = async (input: RecordDecisionInput): Promise<RecordDecisionResult> => {
  const inputsHash = input.inputsHash ?? (await stableHashJson(input.inputs ?? null));
  const outputsHash = input.outputsHash ?? (await stableHashJson(input.outputs ?? null));

  const action = input.jobId
    ? `phil.${input.jobId}.${input.decisionKind}`
    : `phil.${input.decisionKind}`;

  const { id, error } = await writeAuditLog({
    client: input.client,
    action,
    status: input.status ?? 'CLEARED',
    nonprofitId: input.nonprofitId ?? null,
    userId: input.actorId ?? null,
    auditDecision: input.decisionKind,
    metadata: {
      writer: 'edge.shared.philPolicyEngine.recordDecision',
      job_id: input.jobId ?? null,
      run_id: input.runId ?? null,
      reason: input.reason ?? null,
      // Truncate to 16 hex chars (~64 bits of collision resistance) so the
      // metadata column stays compact. Full hash recomputable from inputs.
      inputs_hash: inputsHash.slice(0, 16),
      outputs_hash: outputsHash.slice(0, 16),
    },
  });

  return { auditId: id, inputsHash, outputsHash, error };
};
