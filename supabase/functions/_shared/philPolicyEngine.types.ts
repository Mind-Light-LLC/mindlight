import type {
  PhilEvidenceCitation,
  PhilEvidenceTrace,
  PhilSourceClass,
} from './philEvidenceTypes.ts';

export type PhilJobId =
  | 'campaign_launch'
  | 'grant_pursuit_decision'
  | 'grant_draft_builder'
  | 'analyze_grant_eligibility'
  | 'funder_brief'
  | 'weekly_revenue_review'
  | 'event_creation'
  | 'program_creation';

export type PhilPack =
  'general' | 'team' | 'financials' | 'donors' | 'campaigns' | 'grants' | 'events' | 'programs';

export type PhilSourceMode = 'internal_only' | 'internal_then_research';

export type PhilApprovalMode = 'answer_only' | 'draft_and_approve';

export type PhilIntent = 'answer' | 'analysis' | 'draft_action';

export type PhilJobStatus =
  | 'pursue'
  | 'monitor'
  | 'pass'
  | 'insufficient_verified_data'
  | 'ready_for_approval'
  | 'needs_verified_inputs'
  | 'completed'
  | 'provisional';

export interface PhilSkillDefinition {
  id: string;
  pack: PhilPack;
  kind: 'read' | 'calculate' | 'research' | 'draft' | 'mutate' | 'approve';
  requiredSources: string[];
  allowedTools: string[];
}

export interface PhilResearchToolDefinition {
  id: string;
  domains: string[];
  sourceClass: PhilSourceClass;
  authorityRank: number;
  freshnessSlaHours: number;
  costTier: 'low' | 'medium' | 'high';
  allowedForJobs: PhilJobId[];
}

/**
 * Display pack for the client starter palette. Distinct from the engine `pack`
 * (routing capability): a job routes under `pack: 'grants'` but is grouped under
 * the user-facing `'Money In'` starter pack. Authored literally on the record so
 * the single source stays explicit (no inference in the generator).
 */
export type PhilDisplayPack = 'Money In' | 'Money Tracked' | 'Impact Proven' | 'Team Aligned';

export interface PhilJobDefinition {
  id: PhilJobId;
  label: string;
  pack: PhilPack;
  goal: string;
  defaultCapabilityKey: string;
  allowedSkills: string[];
  allowedResearchTools: string[];
  approvalPolicy: PhilApprovalMode;
  outputType: 'decision' | 'draft' | 'brief' | 'review';
  evaluatorId: string;
  intent: PhilIntent;
  supportingPacks: PhilPack[];
  outputInstruction: string;
  /**
   * Client starter-palette surface (optional). A job is rendered as a starter
   * chip only when it declares `starterDescription` + `starterPrompt` + a
   * `displayPack`. Jobs without these (e.g. event_creation, program_creation)
   * are routable but do not appear in the starter palette, matching the current
   * hand-written PHIL_V1_JOB_STARTERS set. Copy must be house-style (no em dashes).
   */
  starterDescription?: string;
  starterPrompt?: string;
  displayPack?: PhilDisplayPack;
  /** Optional client sourceContext carried into the starter (e.g. { jobId }). */
  starterSourceContext?: Record<string, unknown>;
}

export interface PhilRoutingDecision {
  jobId: PhilJobId | null;
  jobLabel: string | null;
  primaryPack: PhilPack;
  primaryCapability: string;
  supportingPacks: PhilPack[];
  requiredCalculationPacks: PhilPack[];
  intent: PhilIntent;
  approvalMode: PhilApprovalMode;
  sourceMode: PhilSourceMode;
  allowedSkills: string[];
  allowedResearchTools: string[];
  routeReason: string;
  routingReason: string;
  evaluatorId: string | null;
  researchPolicy: 'official_first';
  outputType: PhilJobDefinition['outputType'] | null;
  jobGoal: string | null;
  outputInstruction: string | null;
  researchEscalationReason: string | null;
}

export interface PhilEvidenceBundle {
  claims: string[];
  citations: PhilEvidenceCitation[];
  freshness: string | null;
  confidence: number;
  sourceTrace: PhilEvidenceTrace[];
  provisional: boolean;
}

export interface PhilJobEvaluation {
  status: PhilJobStatus;
  score: number;
  blockers: string[];
  missingEvidence: string[];
  recommendedNextState: string;
}

export interface PhilToolTraceEntry {
  toolId: string;
  label: string;
  pack: PhilPack | 'research' | 'policy';
  status: 'used' | 'skipped';
  reason: string;
  sourceCount: number;
  confidence: number;
}
