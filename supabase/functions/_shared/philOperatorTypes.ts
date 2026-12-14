import type {
  PhilEvidenceBundle,
  PhilJobEvaluation,
  PhilRoutingDecision,
} from './philPolicyEngine.ts';

export const PHIL_OPERATOR_PIPELINE_VERSION = 1 as const;
export const PHIL_OPERATOR_SCHEMA_VERSION = 1 as const;

export type PhilOperatorPhase = 'understand' | 'plan' | 'materialize';
export type PhilOperatorPhaseStatus = 'completed' | 'failed' | 'degraded';
export type PhilRequestedOutcome = 'answer_only' | 'draft_action' | 'decision' | 'brief';
export type PhilCircuitState = 'closed' | 'open' | 'half_open';
export type PhilContractStatus = 'passed' | 'failed';

export type PhilPhaseSourceRef = {
  kind:
    | 'user_message'
    | 'attachment'
    | 'context_asset'
    | 'verified_internal'
    | 'official'
    | 'runtime_memory'
    | 'workflow_trace';
  id: string | null;
  label: string;
  url: string | null;
};

export type PhilActionProposal = {
  actionName: string;
  requiresApproval: boolean;
  title: string;
  payload: Record<string, unknown>;
};

export type UnderstandPayloadV1 = {
  normalizedPrompt: string;
  turnKind: string;
  routingDecision: PhilRoutingDecision;
  requestedOutcome: PhilRequestedOutcome;
  constraints: string[];
  successCriteria: string[];
  extractedSourceContext: Record<string, unknown>;
  rationaleShort: string;
};

export type PlanObjectiveV1 = {
  id: string;
  title: string;
  description: string;
  dependsOn: string[];
  requiredData: string[];
  blockedReason: string | null;
};

export type PlanPayloadV1 = {
  materializer: string;
  capabilityKey: string | null;
  approvalMode: string;
  requiredPacks: string[];
  objectives: PlanObjectiveV1[];
  coverageMap: Array<{
    successCriterion: string;
    objectiveId: string | null;
    blockedReason: string | null;
  }>;
  evidenceRequirements: string[];
  fallbackStrategy: string;
  rationaleShort: string;
};

export type MaterializePayloadV1 = {
  responseText: string;
  evidenceBundle: PhilEvidenceBundle | null;
  evaluation: PhilJobEvaluation | null;
  sourceCitations: Array<Record<string, unknown>>;
  actionProposals: PhilActionProposal[];
  persistenceIntent: 'none' | 'draft_work_item';
  degradedReason: string | null;
  rationaleShort: string;
};

export type PhilPhaseArtifactV1<TPayload> = {
  schemaVersion: typeof PHIL_OPERATOR_SCHEMA_VERSION;
  phase: PhilOperatorPhase;
  runId: string | null;
  nonprofitId: string;
  conversationId: string | null;
  taskId: string | null;
  profileId: string | null;
  createdAt: string;
  parentArtifactId: string | null;
  payload: TPayload;
  modelConfidence: number;
  heuristicScore: number;
  confidence: number;
  sources: PhilPhaseSourceRef[];
  rationaleShort: string;
  contractStatus: PhilContractStatus;
  contractRejectReasons: string[];
  breakerKey: string | null;
  artifactId?: string;
};

export type UnderstandArtifactV1 = PhilPhaseArtifactV1<UnderstandPayloadV1>;
export type PlanArtifactV1 = PhilPhaseArtifactV1<PlanPayloadV1>;
export type MaterializeArtifactV1 = PhilPhaseArtifactV1<MaterializePayloadV1>;

export type PhilPhaseSummaryV1 = {
  phase: PhilOperatorPhase;
  status: PhilOperatorPhaseStatus;
  confidence: number;
  sourceCount: number;
  contractPassed: boolean;
  breakerState: PhilCircuitState;
  rejectReasons: string[];
};

export type PhilCircuitEventV1 = {
  breakerKey: string;
  state: PhilCircuitState;
  event: 'allow' | 'blocked' | 'opened' | 'closed' | 'half_open' | 'failed';
  reason: string;
  createdAt: string;
};
