export type PhilUiActionGate = {
  activityKey: string;
  availability: 'available' | 'blocked';
  reasonCode: string;
  reasonText: string;
  upgradePath: string | null;
  requestAccessHint: string | null;
};

export type PhilUiAction =
  | {
      type: 'navigate_mode';
      label: string;
      modeKey: string;
      gate: PhilUiActionGate;
    }
  | {
      type: 'open_creation_flow';
      label: string;
      entityKind: 'event' | 'campaign' | 'program' | 'grant';
      presentation: 'full_screen' | 'modal';
      prefill: Record<string, unknown>;
      gate: PhilUiActionGate;
    }
  | {
      type: 'open_file_upload';
      label: string;
      scope?: 'grants' | 'financials' | 'donors' | 'knowledge' | 'general';
      accept?: string;
      gate: PhilUiActionGate;
    }
  | {
      type: 'stage_standing_task';
      label: string;
      prompt: string;
      gate: PhilUiActionGate;
    }
  | {
      type: 'trigger_export';
      label: string;
      exportKind: 'org_record' | 'board_package' | 'grant_spend_csv' | 'loi_docx';
      gate: PhilUiActionGate;
    }
  | {
      type: 'open_team_invite';
      label: string;
      prefill: Record<string, unknown>;
      gate: PhilUiActionGate;
    }
  | {
      type: 'open_integration_connect';
      label: string;
      provider: string;
      gate: PhilUiActionGate;
    }
  | {
      type: 'seed_followup';
      label: string;
      prompt: string;
      submit: boolean;
      gate: PhilUiActionGate;
    }
  | {
      type: 'handoff_to_operator';
      label: string;
      prompt: string;
      capabilityKey: string | null;
      sourceContext: Record<string, unknown> | null;
      gate: PhilUiActionGate;
    };

/**
 * Grounding status for a factual claim or a whole turn - mirror of the
 * `phil-v2` edge contract (`supabase/functions/phil-v2/envelope.ts`).
 */
export type GroundingStatus = 'verified' | 'unverified' | 'abstained';

export type GroundedClaim = {
  text: string;
  status: GroundingStatus;
  /** ids into `message.sourceCitations` that support this claim. */
  citationIds: string[];
};

/** Per-turn grounding. Populated by the M2 verifier; absent until then. */
export type PhilGrounding = {
  status: GroundingStatus;
  claims: GroundedClaim[];
};

export type PhilResponseEnvelope = {
  version: 'PhilResponseEnvelopeV1';
  mode: 'assist' | 'tactical';
  status: string;
  message: {
    text: string;
    reasoningSummary: unknown;
    sourceCitations: unknown[];
    /** Per-turn grounding (M2 verifier output). Absent until M2 ships. */
    grounding?: PhilGrounding;
  };
  run: {
    assistantRunId: string | null;
    taskStateId: string | null;
    uiJobs: unknown[];
    workflowTrace: unknown[];
    phaseSummary: unknown[];
    circuitEvents: unknown[];
    calculationResults: unknown[];
    memoryPromotions: unknown[];
    missingData: unknown[];
    persistence: unknown;
    operatorPipelineVersion: number | null;
    quota: unknown;
  };
  artifacts: {
    draftAction: unknown;
    approvalPacket: unknown;
    eventDraft: unknown;
    programDraft: unknown;
    campaignDraft: unknown;
    activeEntities: unknown[];
    communicationBundle: unknown;
    taskPlan: unknown;
    /** LAM: ordered steps; see `mergeLamClientValidation` when `VITE_PHIL_LAM_VALIDATE=1`. */
    taskActions: unknown;
    workflowRequestDraft: unknown;
  };
  uiActions: PhilUiAction[];
  runtime?: unknown;
};

const asArray = <T>(value: T[] | null | undefined) => (Array.isArray(value) ? value : []);

const asText = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const asOptionalText = (value: unknown) => (typeof value === 'string' ? value : null);

export const normalizePhilEnvelope = (
  payload: Record<string, unknown> | null | undefined,
  mode: 'assist' | 'tactical' = 'tactical',
): PhilResponseEnvelope => {
  const existing = payload?.envelope;
  if (
    existing &&
    typeof existing === 'object' &&
    !Array.isArray(existing) &&
    (existing as { version?: unknown }).version === 'PhilResponseEnvelopeV1'
  ) {
    const envelope = existing as PhilResponseEnvelope;
    return {
      ...envelope,
      uiActions: asArray(envelope.uiActions),
      run: {
        ...envelope.run,
        uiJobs: asArray(envelope.run?.uiJobs),
        workflowTrace: asArray(envelope.run?.workflowTrace),
        phaseSummary: asArray(envelope.run?.phaseSummary),
        circuitEvents: asArray(envelope.run?.circuitEvents),
        calculationResults: asArray(envelope.run?.calculationResults),
        memoryPromotions: asArray(envelope.run?.memoryPromotions),
        missingData: asArray(envelope.run?.missingData),
      },
      artifacts: {
        ...envelope.artifacts,
        activeEntities: asArray(envelope.artifacts?.activeEntities),
        taskActions: envelope.artifacts?.taskActions ?? null,
      },
      message: {
        ...envelope.message,
        sourceCitations: asArray(envelope.message?.sourceCitations),
      },
    };
  }

  return {
    version: 'PhilResponseEnvelopeV1',
    mode,
    status: payload?.isRateLimited ? 'blocked' : 'completed',
    message: {
      text: asText(payload?.response) || asText(payload?.analysis),
      reasoningSummary: payload?.reasoningSummary ?? null,
      sourceCitations: asArray(payload?.sourceCitations as unknown[]),
    },
    run: {
      assistantRunId: asOptionalText(payload?.assistantRunId),
      taskStateId:
        payload?.taskState && typeof payload.taskState === 'object'
          ? asOptionalText((payload.taskState as Record<string, unknown>).id)
          : null,
      uiJobs: asArray(payload?.uiJobs as unknown[]),
      workflowTrace: asArray(payload?.workflowTrace as unknown[]),
      phaseSummary: asArray(payload?.phaseSummary as unknown[]),
      circuitEvents: asArray(payload?.circuitEvents as unknown[]),
      calculationResults: asArray(payload?.calculationResults as unknown[]),
      memoryPromotions: asArray(payload?.memoryPromotions as unknown[]),
      missingData: asArray(payload?.missingData as unknown[]),
      persistence: payload?.persistence ?? null,
      operatorPipelineVersion:
        typeof payload?.operatorPipelineVersion === 'number'
          ? payload.operatorPipelineVersion
          : null,
      quota: payload?.quota ?? null,
    },
    artifacts: {
      draftAction: payload?.draftAction ?? null,
      approvalPacket: payload?.approvalPacket ?? null,
      eventDraft: payload?.eventDraft ?? null,
      programDraft: payload?.programDraft ?? null,
      campaignDraft: payload?.campaignDraft ?? null,
      activeEntities: asArray(payload?.activeEntities as unknown[]),
      communicationBundle: payload?.communicationBundle ?? null,
      taskPlan: payload?.taskPlan ?? null,
      taskActions: payload?.taskActions ?? null,
      workflowRequestDraft: payload?.workflowRequestDraft ?? null,
    },
    uiActions: asArray(payload?.uiActions as PhilUiAction[]),
    runtime: payload?.runtime ?? null,
  };
};
