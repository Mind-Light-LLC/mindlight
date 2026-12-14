/**
 * Canonical Phil emit envelope contract, builders, and runtime type guard shared
 * across the web application and Deno Edge functions.
 *
 * Evidence is first-class and validated: message.evidence carries citations and
 * the validate-phase verdict. Zero external dependencies. No any.
 */

import type { LamRiskClass, TaskActionV1 } from './lamSchema.ts';
import type { PhilCitation } from './philCitation.ts';
import type { PhilBlock, PhilCard } from './philEnvelopeBlocks.ts';

export * from './philEnvelopeBlocks.ts';

export const PHIL_ENVELOPE_VERSION = 'PhilV3Envelope' as const;

/** Terminal status of a Phil turn. */
export type PhilStatus = 'completed' | 'blocked' | 'clarify' | 'abstained' | 'support' | 'denied';

/** Per-claim monetary value-fidelity check against cited evidence rows. */
export interface PhilMonetaryFidelity {
  claimKey: string;
  statedValue: number;
  evidenceValue: number | null;
  delta: number | null;
  normalizedError: number | null;
  tolerance: number;
  withinTolerance: boolean;
}

/** Value-fidelity roll-up folded into the turn evidence verdict. */
export interface PhilValueFidelityVerdict {
  enforced: boolean;
  resolved: boolean;
  ok: boolean;
  claims: PhilMonetaryFidelity[];
  divergentClaimKeys: string[];
}

/** Validate-phase verdict attached to the emitted envelope. */
export interface PhilEvidenceVerdict {
  enforced: boolean;
  ok: boolean;
  reason: string | null;
  factualClaimCount: number;
  citedClaimCount: number;
  valueFidelity: PhilValueFidelityVerdict;
}

/** One ordered `send_to_user` delivery beat rendered as its own chat bubble. */
export interface PhilDeliveryBeat {
  readonly index: number;
  readonly kind: string;
  readonly text: string;
  readonly blocks: readonly PhilBlock[];
  readonly citations: readonly PhilCitation[];
  readonly expects: string;
  readonly workItemId: string | null;
}

/** Multi-beat delivery metadata; present only when a turn delivered two or more beats. */
export interface PhilSendToUserMeta {
  readonly beats: readonly PhilDeliveryBeat[];
}

/** User-visible message plus its first-class validated evidence and optional typed blocks. */
export interface PhilMessage {
  text: string;
  reasoningSummary: string | null;
  evidence: {
    citations: PhilCitation[];
    verdict: PhilEvidenceVerdict;
  };
  blocks?: PhilBlock[];
  /** Ordered delivery beats; omitted for single-beat turns so the wire stays unchanged. */
  sendToUser?: PhilSendToUserMeta;
}

/** Skill reference and governance approval class for the turn. */
export interface PhilSkillRef {
  name: string;
  version: string;
  approvalClass: LamRiskClass;
}

/** One option of a structured clarifying question chip. */
export interface PhilClarifyOption {
  label: string;
  description?: string;
}

/** Structured clarifying question rendered as tappable chips plus free-text fallback. */
export interface PhilClarifyQuestion {
  header: string;
  question: string;
  options: PhilClarifyOption[];
  /** Index into `options` of the suggested answer, shown with a Suggested tag. */
  recommended?: number;
  /** One line on why Phil asks this question. */
  why?: string;
  /** Key of the `artifacts.creationDraft` field this question fills. */
  fieldKey?: string;
}

/** How far one creation draft field has got: answered, suggested by Phil, or still empty. */
export type PhilCreationDraftFieldState = 'filled' | 'suggested' | 'empty';

/** One field of the record a creation flow is drafting. */
export interface PhilCreationDraftField {
  key: string;
  label: string;
  /** Display value, already formatted. Absent or null while empty. */
  value?: string | null;
  state: PhilCreationDraftFieldState;
  /** Where a filled or suggested value came from, for example `your message`. */
  source?: string;
}

/**
 * The record a creation flow is drafting, filled in as answers arrive. Display
 * only: nothing is saved until the person approves the staged action.
 */
export interface PhilCreationDraft {
  /** Capability the draft would stage on approval, for example `event-create`. */
  capability: string;
  title: string;
  fields: PhilCreationDraftField[];
}

/** Closed set of deterministic client capability triggers a workspace action chip may invoke. */
export type PhilWorkspaceActionKind =
  | 'open_file_upload'
  | 'open_integration_connect'
  | 'navigate_mode'
  | 'open_creation_flow'
  | 'open_team_invite'
  | 'stage_standing_task'
  | 'trigger_export'
  | 'seed_followup';

export interface PhilWorkspaceAction {
  kind: PhilWorkspaceActionKind;
  label: string;
  provider?: string;
  modeKey?: string;
  scope?: 'grants' | 'financials' | 'donors' | 'knowledge' | 'general';
  accept?: string;
  entityKind?: 'event' | 'campaign' | 'program' | 'grant';
  exportKind?: 'org_record' | 'board_package' | 'grant_spend_csv' | 'loi_docx';
  prompt?: string;
  prefill?: Record<string, unknown>;
}

/** Side-effect proposals, cards, clarifying questions, follow-ups, and workspace actions. */
export interface PhilArtifacts {
  taskActions: TaskActionV1[];
  draftAction: Record<string, unknown> | null;
  cards: PhilCard[];
  questions?: PhilClarifyQuestion[];
  followUps?: readonly string[];
  workspaceActions?: readonly PhilWorkspaceAction[];
  /** The record a creation flow is drafting; present only on ask-first turns that build one. */
  creationDraft?: PhilCreationDraft;
}

/** Cite-or-strip verifier accounting for the turn (counts, citation keys, and sha256 only). */
export interface PhilVerifyStats {
  sentencesIn: number;
  sentencesKept: number;
  droppedUnresolved: number;
  droppedUnstagedAction: number;
  droppedForLength: number;
  keptByBlockAttribution: number;
  stripRatio: number;
  droppedMarkers: Array<{ marker: string; reason: string }>;
  rawAnswerSha256: string;
  rawAnswerChars: number;
}

/** One read tool receipt recording how many payload records fed the model. */
export interface PhilRecordConsulted {
  tool: string;
  records: number;
}

/** Recoverable specialist abstain that handed control back to assist. */
export interface PhilHandback {
  skill: string;
  reason: string;
}

/** Sub-agent execution receipt when Phil delegated the turn. */
export interface PhilSubAgent {
  agent: string;
  label: string;
  toolsCalled: string[];
  recordsConsulted: PhilRecordConsulted[];
  stop: 'final' | 'budget_finalized' | 'provider_error' | 'error';
}

/** Run and telemetry metadata block for the turn. */
export interface PhilMeta {
  runId: string | null;
  sessionId: string | null;
  channel: string;
  modelId: string | null;
  provider: string | null;
  latencyMs: number | null;
  tokens?: { prompt: number; completion: number; total: number } | null;
  orgClock?: number | null;
  verify?: PhilVerifyStats | null;
  toolsOffered?: string[] | null;
  toolsCalled?: string[] | null;
  recordsConsulted?: PhilRecordConsulted[] | null;
  handback?: PhilHandback | null;
  subAgent?: PhilSubAgent | null;
}

/** Canonical emit envelope across every skill, client, and channel. */
export interface PhilEnvelope {
  version: typeof PHIL_ENVELOPE_VERSION;
  status: PhilStatus;
  skill: PhilSkillRef | null;
  message: PhilMessage;
  artifacts: PhilArtifacts;
  meta: PhilMeta;
}

/** Documented projection from legacy envelope fields onto the canonical shape. */
export interface PhilEnvelopeFieldMapping {
  v1?: string;
  v2?: string;
  v3: string;
  note?: string;
}

export const ENVELOPE_FIELD_MAP: ReadonlyArray<PhilEnvelopeFieldMapping> = [
  { v1: 'version', v2: 'meta.runVersion', v3: 'version' },
  {
    v1: 'status',
    v2: 'ok',
    v3: 'status',
    note: 'boolean ok -> status union with clarify/abstained',
  },
  { v1: 'mode', v3: 'skill.name', note: 'assist/tactical mode replaced by which skill ran' },
  { v1: 'message.text', v2: 'message.text', v3: 'message.text' },
  { v1: 'message.reasoningSummary', v3: 'message.reasoningSummary' },
  {
    v1: 'message.evidence',
    v2: 'message.sourceCitations',
    v3: 'message.evidence.citations',
    note: 'unified onto typed PhilCitation; validated, not decorative',
  },
  {
    v1: 'runtime.evidenceEnforcement',
    v2: 'evidenceEnforcement',
    v3: 'message.evidence.verdict',
    note: 'promotes the enforcement runtime to a first-class verdict on message.evidence',
  },
  {
    v2: 'message.grounding',
    v3: 'message.evidence.verdict',
    note: 'per-turn grounding roll-up folded into the verdict',
  },
  {
    v1: 'artifacts.taskActions',
    v2: 'envelope.artifacts.taskActions',
    v3: 'artifacts.taskActions',
    note: 'LAM TaskActionV1[]',
  },
  {
    v1: 'artifacts.draftAction',
    v2: 'envelope.artifacts.draftAction',
    v3: 'artifacts.draftAction',
  },
  {
    v2: 'envelope.artifacts.intakeForm / workBuilder / workflow CTA',
    v3: 'artifacts.cards',
    note: 'superseded by the extensible PhilCard framework (kind maps to a client renderer)',
  },
  { v1: 'run.assistantRunId', v2: 'meta.runId', v3: 'meta.runId' },
  { v2: 'meta.nonprofitId', v3: 'meta.sessionId', note: 'org identity lives on the session row' },
  { v2: 'meta.model', v3: 'meta.modelId' },
  { v2: 'meta.latencyMs', v3: 'meta.latencyMs' },
  {
    v1: 'uiActions',
    v3: 'artifacts.taskActions',
    note: 'bespoke uiActions superseded by LAM TaskActions',
  },
  {
    v2: 'toolTrace / researchTrace / phaseSummary / circuitEvents',
    v3: 'dropped',
    note: 'trace arrays are step-stream concerns carried on NDJSON',
  },
  {
    v1: 'run.quota',
    v3: 'dropped',
    note: 'quota is a session/ingress concern resolved before the loop runs',
  },
] as const;

/** Construct a completed envelope with additive optional artifact slices. */
export function buildCompletedEnvelope(args: {
  skill: PhilSkillRef;
  message: PhilMessage;
  artifacts?: Partial<PhilArtifacts>;
  meta: PhilMeta;
}): PhilEnvelope {
  return {
    version: PHIL_ENVELOPE_VERSION,
    status: 'completed',
    skill: args.skill,
    message: args.message,
    artifacts: {
      taskActions: args.artifacts?.taskActions ?? [],
      draftAction: args.artifacts?.draftAction ?? null,
      cards: args.artifacts?.cards ?? [],
      ...(args.artifacts?.questions && args.artifacts.questions.length > 0
        ? { questions: args.artifacts.questions }
        : {}),
      ...(args.artifacts?.followUps && args.artifacts.followUps.length > 0
        ? { followUps: args.artifacts.followUps }
        : {}),
      ...(args.artifacts?.workspaceActions && args.artifacts.workspaceActions.length > 0
        ? { workspaceActions: args.artifacts.workspaceActions }
        : {}),
      ...(args.artifacts?.creationDraft ? { creationDraft: args.artifacts.creationDraft } : {}),
    },
    meta: args.meta,
  };
}

/** Construct a terminal non-completed envelope (blocked, clarify, abstained, support, denied). */
export function buildTerminalEnvelope(args: {
  status: Exclude<PhilStatus, 'completed'>;
  text: string;
  skill?: PhilSkillRef | null;
  verdict?: PhilEvidenceVerdict;
  meta: PhilMeta;
}): PhilEnvelope {
  const okDefault =
    args.status !== 'blocked' && args.status !== 'support' && args.status !== 'denied';
  return {
    version: PHIL_ENVELOPE_VERSION,
    status: args.status,
    skill: args.skill ?? null,
    message: {
      text: args.text,
      reasoningSummary: null,
      evidence: {
        citations: [],
        verdict: args.verdict ?? {
          enforced: false,
          ok: okDefault,
          reason: args.status === 'blocked' ? args.text : null,
          factualClaimCount: 0,
          citedClaimCount: 0,
          valueFidelity: {
            enforced: false,
            resolved: false,
            ok: okDefault,
            claims: [],
            divergentClaimKeys: [],
          },
        },
      },
    },
    artifacts: { taskActions: [], draftAction: null, cards: [] },
    meta: args.meta,
  };
}

/** Structural type guard for a client-received envelope. Never throws. */
export function isPhilEnvelope(value: unknown): value is PhilEnvelope {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  if (e.version !== PHIL_ENVELOPE_VERSION && e.version !== 'PhilEnvelope') return false;
  const status = e.status;
  const validStatus =
    status === 'completed' ||
    status === 'blocked' ||
    status === 'clarify' ||
    status === 'abstained' ||
    status === 'support' ||
    status === 'denied';
  if (!validStatus) return false;
  return typeof e.message === 'object' && e.message !== null;
}

// Temporary bridge aliases for Wave 4 edge _shared/philV3 migration.
export const PHIL_V3_ENVELOPE_VERSION = PHIL_ENVELOPE_VERSION;
export const isPhilV3Envelope = isPhilEnvelope;
export type PhilV3Status = PhilStatus;
export type PhilV3MonetaryFidelity = PhilMonetaryFidelity;
export type PhilV3ValueFidelityVerdict = PhilValueFidelityVerdict;
export type PhilV3EvidenceVerdict = PhilEvidenceVerdict;
export type PhilV3DeliveryBeat = PhilDeliveryBeat;
export type PhilV3SendToUserMeta = PhilSendToUserMeta;
export type PhilV3Message = PhilMessage;
export type PhilV3SkillRef = PhilSkillRef;
export type PhilV3ClarifyOption = PhilClarifyOption;
export type PhilV3ClarifyQuestion = PhilClarifyQuestion;
export type PhilV3CreationDraftFieldState = PhilCreationDraftFieldState;
export type PhilV3CreationDraftField = PhilCreationDraftField;
export type PhilV3CreationDraft = PhilCreationDraft;
export type PhilV3WorkspaceActionKind = PhilWorkspaceActionKind;
export type PhilV3WorkspaceAction = PhilWorkspaceAction;
export type PhilV3Artifacts = PhilArtifacts;
export type PhilV3VerifyStats = PhilVerifyStats;
export type PhilV3RecordConsulted = PhilRecordConsulted;
export type PhilV3Handback = PhilHandback;
export type PhilV3SubAgent = PhilSubAgent;
export type PhilV3Meta = PhilMeta;
export type PhilV3Envelope = PhilEnvelope;
