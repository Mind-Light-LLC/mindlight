import { mergeLamClientValidation } from '../../lam/runtime/mergeLamClientValidation';
import type { PhilEnvelope } from '@/types/philEnvelope';
import type { PhilUiAction, PhilUiActionGate } from '../philEnvelope';
import type { PhilRequestArgs } from './types';
import { mapPhilCitationsToSourceCitations, resolvePhilTurnText } from './mapEnvelopeHelpers';
import { boundBlocksClient } from './boundBlocksClient';
import { boundEvidenceVerdictClient } from './boundEvidenceVerdictClient';
import {
  resolveDocumentUploadSafetyNetActions,
  resolveWorkspaceUiActions,
} from './mapWorkspaceUiActions';

const ONBOARDING_CAPABILITY_PROMPT_RE =
  /\b(?:what (?:can|could|would|will) you (?:do|help)|how (?:can|could|would) you help|what do you do|who are you|what are you|how do you work)\b/i;

const ONBOARDING_NAV_GATE: PhilUiActionGate = {
  activityKey: 'dashboard_nav',
  availability: 'available',
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

const FOLLOW_UP_GATE: PhilUiActionGate = {
  activityKey: 'phil.chat',
  availability: 'available',
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

const MAX_FOLLOW_UP_ACTIONS = 3;
const MAX_FOLLOW_UP_LABEL_CHARS = 120;

export type PhilEnvelopeInput =
  | PhilEnvelope
  | (Omit<PhilEnvelope, 'artifacts'> & {
      artifacts: PhilEnvelope['artifacts'] & {
        followUps?: readonly string[];
        workspaceActions?: readonly unknown[];
      };
    });

export function resolveFollowUpUiActions(
  rawFollowUps: unknown,
  status: string,
  existingActions: readonly PhilUiAction[] = [],
): PhilUiAction[] {
  if (status !== 'completed') return [];
  if (!Array.isArray(rawFollowUps)) return [];

  const seen = new Set<string>(
    existingActions
      .map((action) => action.label.trim().toLowerCase())
      .filter((label) => label.length > 0),
  );
  const out: PhilUiAction[] = [];

  for (const candidate of rawFollowUps) {
    if (typeof candidate !== 'string') continue;
    const label = candidate.trim();
    if (label.length === 0 || label.length > MAX_FOLLOW_UP_LABEL_CHARS) continue;
    const normalized = label.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    out.push({
      type: 'seed_followup',
      label,
      prompt: label,
      submit: false,
      gate: FOLLOW_UP_GATE,
    });
    if (out.length >= MAX_FOLLOW_UP_ACTIONS) break;
  }

  return out;
}

export const ONBOARDING_UI_ACTIONS: readonly PhilUiAction[] = [
  {
    type: 'navigate_mode',
    label: 'Import Donors CSV',
    modeKey: 'donors:directory',
    gate: ONBOARDING_NAV_GATE,
  },
  {
    type: 'navigate_mode',
    label: 'Connect QuickBooks or Bank',
    modeKey: 'settings:integrations',
    gate: ONBOARDING_NAV_GATE,
  },
  {
    type: 'navigate_mode',
    label: 'Map Funds & Books',
    modeKey: 'financials:funds',
    gate: ONBOARDING_NAV_GATE,
  },
  {
    type: 'navigate_mode',
    label: 'Add Grants & Award Letters',
    modeKey: 'grants:applications',
    gate: ONBOARDING_NAV_GATE,
  },
  {
    type: 'navigate_mode',
    label: 'Import Programs',
    modeKey: 'programs:import',
    gate: ONBOARDING_NAV_GATE,
  },
];

export function resolveOnboardingUiActions(
  prompt: string,
  status: string,
  hasStructuredOutput = false,
): PhilUiAction[] {
  if (status !== 'completed' || hasStructuredOutput) return [];
  if (!ONBOARDING_CAPABILITY_PROMPT_RE.test(prompt)) return [];
  return [...ONBOARDING_UI_ACTIONS];
}

/**
 * Map a `PhilEnvelope` to the tactical response object the dashboard renders.
 * The UI render layer is unchanged: text, citations, taskActions, draftAction,
 * and the native v3 `cards` flow through.
 *
 * Status handling is honest:
 *   - `completed`  : the answer text (or a card shim when text is empty).
 *   - `abstained`  : the skill declined; renders the abstain copy, NOT fake success.
 *   - `blocked`    : evidence / governance refusal; renders the blocked copy.
 *   - `clarify`    : Phil needs context; renders the clarify prompt, not an answer.
 *
 * v2-only fields v3 does not carry (intakeForm, workBuilder, programArtifactDraft,
 * researchTrace, etc.) map to null / empty; the UI already tolerates null.
 */
export function mapPhilEnvelopeToTacticalShape(
  envelope: PhilEnvelopeInput | null | undefined,
  args: PhilRequestArgs,
) {
  const { prompt, runtime = null, modeKey = null, taskState = null } = args;

  const env = envelope ?? null;
  const status = env?.status ?? 'completed';
  const meta = env?.meta ?? null;
  // v3 writes this identifier to audit_logs as a correlation id. It is NOT a
  // public.phil_assistant_runs primary key, so exposing it as assistantRunId
  // makes phil_feedback inserts violate their FK.
  const runCorrelationId = meta?.runId ?? null;
  const assistantRunId = null;

  const artifacts = env?.artifacts ?? null;
  const taskActions = Array.isArray(artifacts?.taskActions) ? artifacts!.taskActions : [];
  const draftAction = artifacts?.draftAction ?? null;
  const cards = Array.isArray(artifacts?.cards) ? artifacts!.cards : [];
  // Structured clarifying questions ("ask instead of answer"). Additive: absent
  // on every answering turn, so the render path below is unchanged without them.
  const clarifyQuestions = Array.isArray(artifacts?.questions) ? artifacts!.questions : [];
  // Ask-first v2: the record the turn is drafting. Additive, passed through
  // untouched (the draft card re-bounds it); absent on every other turn.
  const creationDraft = artifacts?.creationDraft ?? null;
  // Native v3 typed-block render list (Slice 1). Re-bounded at the render edge
  // (the Edge bounds on emit; the client re-bounds on ingest). Absent when the
  // turn carried no blocks (every v1/v2 turn, every current v3 turn), so the
  // legacy `text` + `cards` render path is byte-unchanged.
  const blocks = boundBlocksClient(env?.message?.blocks);

  const sourceCitations = mapPhilCitationsToSourceCitations(
    env?.message?.evidence?.citations ?? [],
  );
  // The validate phase's ruling on those citations. Read alongside them from the
  // same `evidence` block, because citations without the verdict cannot tell an
  // ungrounded completed turn from a fully cited one. Null on every envelope
  // that carried none, so absence is carried rather than faked as a pass.
  const evidenceVerdict = boundEvidenceVerdictClient(env?.message?.evidence?.verdict);

  const text = resolvePhilTurnText(env, cards.length > 0);
  const reasoningSummary = env?.message?.reasoningSummary ?? null;
  const hasStructuredOutput =
    sourceCitations.length > 0 ||
    cards.length > 0 ||
    taskActions.length > 0 ||
    draftAction !== null;
  const rawWorkspaceActions = (artifacts as { workspaceActions?: unknown } | null)
    ?.workspaceActions;
  const workspaceUiActions = resolveWorkspaceUiActions(rawWorkspaceActions, status);
  const safetyNetActions =
    workspaceUiActions.length === 0 ? resolveDocumentUploadSafetyNetActions(prompt, status) : [];
  const primaryWorkspaceActions =
    workspaceUiActions.length > 0 ? workspaceUiActions : safetyNetActions;
  const rawFollowUps = (artifacts as { followUps?: unknown } | null)?.followUps;

  let uiActions: PhilUiAction[];
  if (primaryWorkspaceActions.length > 0) {
    const remainingSlots = Math.max(0, MAX_FOLLOW_UP_ACTIONS - primaryWorkspaceActions.length);
    const followUpUiActions =
      remainingSlots > 0
        ? resolveFollowUpUiActions(rawFollowUps, status, primaryWorkspaceActions).slice(
            0,
            remainingSlots,
          )
        : [];
    uiActions = [...primaryWorkspaceActions, ...followUpUiActions];
  } else {
    const onboardingUiActions = resolveOnboardingUiActions(prompt, status, hasStructuredOutput);
    const followUpUiActions = resolveFollowUpUiActions(rawFollowUps, status, onboardingUiActions);
    uiActions = [...onboardingUiActions, ...followUpUiActions];
  }

  const merged = mergeLamClientValidation({
    message: {
      text,
      sourceCitations,
      reasoningSummary,
    },
    run: {
      assistantRunId,
      workflowTrace: [],
      calculationResults: [],
      memoryPromotions: [],
      missingData: [],
      phaseSummary: [],
      circuitEvents: [],
      operatorPipelineVersion: null,
      uiJobs: undefined,
      persistence: null,
    },
    artifacts: {
      draftAction,
      approvalPacket: null,
      eventDraft: null,
      programDraft: null,
      workflowRequestDraft: null,
      activeEntities: [],
      campaignDraft: null,
      communicationBundle: null,
      taskPlan: null,
      taskActions,
      // Native v3 card render list. Rendered by `PhilCardRenderer`.
      cards,
    },
    uiActions,
    runtime: runtime ?? null,
  });

  const mergedArtifacts = merged.artifacts as Record<string, unknown>;

  return {
    data: (env as unknown as Record<string, unknown> | null) ?? null,
    envelope: merged,
    unknownWorkflow: status === 'abstained' && prompt.trim().length > 0,
    // The legacy promptHash field gates the existing Flag It door. Its value is
    // the run id here; the feature idea itself stays the person's own prompt.
    workflowRequestDraft:
      status === 'abstained' && prompt.trim().length > 0
        ? { promptHash: runCorrelationId ?? 'v3-abstained', promptExcerpt: prompt }
        : null,
    persistence: null,
    taskState,
    status,
    sourceCitations: merged.message.sourceCitations,
    /**
     * The evidence verdict for this turn (grounding + value fidelity). Carried
     * beside `sourceCitations` and rendered by `PhilEvidenceVerdictNote`; null
     * when the envelope carried no verdict.
     */
    evidenceVerdict,
    workflowTrace: [],
    calculationResults: [],
    memoryPromotions: [],
    missingData: [],
    assistantRunId,
    jobId: null,
    jobLabel: null,
    sourceMode: 'internal_only',
    evaluation: null,
    evidenceBundle: null,
    toolTrace: [],
    researchTrace: [],
    activeEntities: [],
    campaignDraft: null,
    communicationBundle: null,
    taskPlan: null,
    taskActions: Array.isArray(mergedArtifacts.taskActions) ? mergedArtifacts.taskActions : null,
    approvalPacket: null,
    phaseSummary: [],
    circuitEvents: [],
    operatorPipelineVersion: null,
    eventDraft: null,
    programDraft: null,
    uiActions,
    dataSources: [],
    runtime: merged.runtime ?? runtime ?? null,
    // v2-only structured artifacts have no v3 producer; v3 emits them as `cards`.
    intakeForm: null,
    workBuilder: null,
    programArtifactDraft: null,
    vendorArtifactDraft: null,
    expenseRequestDraft: null,
    vendorInvoiceDraft: null,
    /** Native v3 cards (the card framework, PR #229). Rendered by `PhilCardRenderer`. */
    cards,
    /** Structured clarifying questions; the chat renders tappable option chips. */
    clarifyQuestions: clarifyQuestions.length > 0 ? clarifyQuestions : null,
    /** Ask-first creation draft; rendered live beside the questions when present. */
    creationDraft,
    /**
     * Native v3 typed-block render list (Slice 1). Rendered in order by
     * `PhilBlockRenderer` when present; when empty, the legacy `text` + `cards`
     * path renders unchanged.
     */
    blocks,
    uiJobs: [
      {
        id: `phil-${runCorrelationId || Date.now()}`,
        taskStateId: taskState?.id || null,
        jobId: null,
        jobLabel: null,
        prompt,
        modeKey: modeKey || 'phil',
        sourceTab: modeKey || 'phil',
        status,
        workflowTrace: [],
        calculationResults: [],
        missingData: [],
        draftAction,
        dataSources: [],
        sourceMode: 'internal_only',
        evaluation: null,
        evidenceBundle: null,
        toolTrace: [],
        researchTrace: [],
        phaseSummary: [],
      },
    ],
    reasoningSummary,
  };
}
