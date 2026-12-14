/**
 * phil-v3 commit-action callers (the client side of the approve -> execute path).
 *
 * The four `commits_on_approve` skills (grant_submit, grant_outcome, mission_seed,
 * mission_edit) STAGE a bounded `draftAction` on the chat envelope and NEVER write in
 * the loop (`supabase/functions/_shared/philV3/core.ts`). Their real writes sit behind
 * distinct `phil-v3` HTTP actions (`.../lib/*Action.ts`). Until now there was no client
 * caller for those endpoints, so a staged action could never be executed from the UI.
 *
 * This module is that missing caller. Each method POSTs the matching `action` to the
 * one `phil-v3` Edge function; the server RE-RUNS the skill gate, stamps
 * `approved_by = the JWT actor` (never a body field), and performs the single audited
 * write. Approval is therefore SERVER-ENFORCED: this client surface is only an
 * affordance, never the gate. Money-safety carries forward untouched: `grant_outcome`
 * can never set `status='awarded'` (the Edge payload type forbids it), and the awarded
 * amount is a HUMAN input on the body, never a model output.
 *
 * The request / result types are a deliberate client mirror of the Edge action bodies
 * (`supabase/functions/phil-v3/lib/*Action.ts`). There is NO cross-runtime import
 * (`src/` <-> `supabase/functions/`) per `.claude/rules/supabase.md`; the shapes are
 * duplicated on purpose and must be kept in step with the Edge originals.
 *
 * No `any`.
 */

import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { PHIL_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';

/** The staged commit kinds plus the standalone grant-approval stamp. */
export type PhilCommitKind =
  | 'grant_approve'
  | 'grant_submit'
  | 'grant_outcome'
  | 'mission_seed'
  | 'mission_edit'
  | 'skill_builder'
  | 'expense_categorize';

/** Human verdict for a grant decision. The model produces neither this nor the amount. */
export type PhilGrantOutcomeVerdict = 'funded' | 'declined';

/**
 * The 990 functional classes an expense may be assigned. Closed set: the Edge
 * rejects anything outside it, so an arbitrary string is unrepresentable here too.
 */
export type PhilFunctionType = 'program' | 'management' | 'fundraising';

/** Mission Ledger sections a single-field edit may address. */
export type PhilMissionEditSection = 'mission' | 'pillar' | 'aspiration' | 'voice_profile';

/**
 * One measured program-outcome the human supplies alongside a grant decision. Client
 * mirror of the Edge `GrantOutcomeMetricInput`. The model produces none of these.
 */
export interface PhilGrantOutcomeMetricInput {
  programId?: string | null;
  metricName: string;
  metricTarget?: number | null;
  metricAchieved?: number | null;
  metricUnit?: string | null;
  measurementPeriod?: string | null;
  notes?: string | null;
}

// ---------------------------------------------------------------------------
// Request params (client mirror of the Edge action bodies).
// ---------------------------------------------------------------------------

export interface PhilGrantApproveParams {
  nonprofitId: string;
  applicationId: string;
}

export interface PhilGrantSubmitParams {
  nonprofitId: string;
  applicationId: string;
}

export interface PhilGrantOutcomeParams {
  nonprofitId: string;
  applicationId: string;
  /** Human verdict (funded | declined). Required. */
  outcome: PhilGrantOutcomeVerdict;
  /** Human-entered; finite >= 0; only meaningful for a funded verdict. */
  awardedAmount?: number | null;
  decisionNotes?: string | null;
  programOutcomes?: PhilGrantOutcomeMetricInput[];
}

/**
 * Assign a transaction's 990 functional class. `functionType` is HUMAN input from
 * the approval card and is never read out of anything the model staged; the Edge
 * re-runs the gate and re-asserts the org scope in SQL before the single UPDATE.
 */
export interface PhilExpenseCategorizeParams {
  nonprofitId: string;
  transactionId: string;
  functionType: PhilFunctionType;
}

export interface PhilMissionSeedParams {
  nonprofitId: string;
  /** The human-confirmed staged draft (the Edge decodes it back to the seed payload). */
  draft: Record<string, unknown>;
  userContext?: string | null;
}

export interface PhilMissionEditParams {
  nonprofitId: string;
  section: PhilMissionEditSection;
  /** Required for a pillar / aspiration edit; the addressed content-table row id. */
  entityId?: string | null;
  field: string;
  newValue: string;
  rationale: string;
  /** At least one source citation (the Edge rejects an empty list). */
  citations: Array<Record<string, unknown>>;
  override?: boolean;
}

export interface PhilSkillBuilderParams {
  nonprofitId: string;
  /** The human-approved staged recipe (the Edge re-validates it through the strict parser). */
  recipe: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Result shapes (client mirror of the Edge action results).
// ---------------------------------------------------------------------------

export interface PhilGrantApproveResult {
  runtime: 'phil-v3';
  action: 'grant_approve';
  disabled?: true;
  approved: boolean;
  applicationId: string | null;
  approvedByUser: string | null;
  approvedAt: string | null;
  text: string;
}

export interface PhilGrantSubmitResult {
  runtime: 'phil-v3';
  action: 'grant_submit';
  disabled?: true;
  decision: 'approved' | 'not_approved' | 'already_submitted' | 'missing';
  submitted: boolean;
  applicationId: string | null;
  text: string;
}

export interface PhilGrantOutcomeResult {
  runtime: 'phil-v3';
  action: 'grant_outcome';
  disabled?: true;
  decision: 'recordable' | 'not_submitted' | 'already_decided' | 'missing';
  recorded: boolean;
  applicationId: string | null;
  programOutcomesInserted: number;
  text: string;
}

export interface PhilMissionSeedResult {
  runtime: 'phil-v3';
  action: 'mission_seed';
  disabled?: true;
  decision: 'seedable' | 'abstain';
  applied: boolean;
  nonprofitId: string | null;
  pillarsInserted: number;
  aspirationsInserted: number;
  text: string;
}

export interface PhilMissionEditResult {
  runtime: 'phil-v3';
  action: 'mission_edit';
  disabled?: true;
  decision: 'editable' | 'missing_rationale' | 'missing_source' | 'contradiction' | 'missing';
  applied: boolean;
  section: string | null;
  field: string | null;
  text: string;
}

export interface PhilSkillBuilderResult {
  runtime: 'phil-v3';
  action: 'skill_builder';
  disabled?: true;
  decision: 'created' | 'invalid' | 'already_exists';
  created: boolean;
  /** The created skill's composer slug (null unless created). */
  slug: string | null;
  text: string;
}

/** The normalized outcome a client renders after a commit call. */
export interface PhilCommitOutcome {
  /** True only when the server actually performed the write this call. */
  ok: boolean;
  /** True when the `phil-v3` runtime flag is off (the Edge returned a disabled marker). */
  disabled: boolean;
  /** The bounded, human-safe copy the Edge returned. */
  text: string;
}

// ---------------------------------------------------------------------------
// Pure helpers (invoke-arg builder + outcome reader). Tested without the api.
// ---------------------------------------------------------------------------

/** Include an optional field only when it carries a value, so an unset param is omitted. */
function withDefined(
  body: Record<string, unknown>,
  extra: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...body };
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== null) out[key] = value;
  }
  return out;
}

/**
 * Build the exact `api.invoke` body for a commit action: the `action` discriminator
 * plus only the fields the endpoint reads. Optional fields are omitted when unset so a
 * bare call stays minimal. Pure and total; the runtime callers below are one line each.
 */
export type PhilCommitParams =
  | PhilGrantApproveParams
  | PhilGrantSubmitParams
  | PhilGrantOutcomeParams
  | PhilMissionSeedParams
  | PhilMissionEditParams
  | PhilSkillBuilderParams
  | PhilExpenseCategorizeParams;

export function buildPhilCommitInvokeArgs(
  kind: PhilCommitKind,
  params: PhilCommitParams,
): Record<string, unknown> {
  if (kind === 'grant_approve' || kind === 'grant_submit') {
    const p = params as PhilGrantApproveParams;
    return { action: kind, nonprofitId: p.nonprofitId, applicationId: p.applicationId };
  }
  if (kind === 'expense_categorize') {
    const p = params as PhilExpenseCategorizeParams;
    return {
      action: kind,
      nonprofitId: p.nonprofitId,
      transactionId: p.transactionId,
      functionType: p.functionType,
    };
  }
  if (kind === 'grant_outcome') {
    const p = params as PhilGrantOutcomeParams;
    return withDefined(
      {
        action: kind,
        nonprofitId: p.nonprofitId,
        applicationId: p.applicationId,
        outcome: p.outcome,
      },
      {
        awardedAmount: p.awardedAmount,
        decisionNotes: p.decisionNotes,
        programOutcomes:
          p.programOutcomes && p.programOutcomes.length > 0 ? p.programOutcomes : undefined,
      },
    );
  }
  if (kind === 'mission_seed') {
    const p = params as PhilMissionSeedParams;
    return withDefined(
      { action: kind, nonprofitId: p.nonprofitId, draft: p.draft },
      { userContext: p.userContext },
    );
  }
  if (kind === 'skill_builder') {
    const p = params as PhilSkillBuilderParams;
    return { action: kind, nonprofitId: p.nonprofitId, recipe: p.recipe };
  }
  const p = params as PhilMissionEditParams;
  return withDefined(
    {
      action: kind,
      nonprofitId: p.nonprofitId,
      section: p.section,
      field: p.field,
      newValue: p.newValue,
      rationale: p.rationale,
      citations: p.citations,
    },
    { entityId: p.entityId, override: p.override === true ? true : undefined },
  );
}

/**
 * Read the true write verdict from an Edge commit result. Each endpoint names its
 * success boolean differently (submitted / recorded / applied / approved); a `disabled`
 * marker (flag off) is honestly surfaced as not-ok. A shape it cannot read fails closed
 * to not-ok with a neutral message (never a false success claim).
 */
export function readPhilCommitOutcome(kind: PhilCommitKind, data: unknown): PhilCommitOutcome {
  if (typeof data !== 'object' || data === null) {
    return { ok: false, disabled: false, text: 'Phil returned an unexpected response.' };
  }
  const d = data as Record<string, unknown>;
  const disabled = d.disabled === true;
  const text = typeof d.text === 'string' && d.text.length > 0 ? d.text : '';
  const flag = ((): boolean => {
    if (kind === 'grant_submit') return d.submitted === true;
    if (kind === 'grant_outcome') return d.recorded === true;
    if (kind === 'mission_seed' || kind === 'mission_edit') return d.applied === true;
    if (kind === 'skill_builder') return d.created === true;
    // `categorized` is false when the gated UPDATE matched no row, which is how a
    // deleted or foreign row surfaces. Reading `approved` here would report a write
    // that never happened.
    if (kind === 'expense_categorize') return d.categorized === true;
    return d.approved === true;
  })();
  return {
    ok: !disabled && flag,
    disabled,
    text: text || (disabled ? 'Phil v3 runtime is disabled.' : ''),
  };
}

// ---------------------------------------------------------------------------
// The intelligence-api methods (composed into the canonical `intelligenceApi`).
// ---------------------------------------------------------------------------

/**
 * The `phil-v3` commit callers. Each is a thin `api.invoke` of the one `phil-v3`
 * function with the matching `action`; the Edge enforces auth + membership + the skill
 * gate and performs the single audited write. Consumed by
 * `usePhilStagedCommitApproval` behind the approval card.
 */
export function intelligenceApiPhilCommitMethods() {
  const methods = {
    philGrantApprove: (params: PhilGrantApproveParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('grant_approve', params)),
    philGrantSubmit: (params: PhilGrantSubmitParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('grant_submit', params)),
    philGrantOutcome: (params: PhilGrantOutcomeParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('grant_outcome', params)),
    philMissionSeed: (params: PhilMissionSeedParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('mission_seed', params)),
    philMissionEdit: (params: PhilMissionEditParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('mission_edit', params)),
    philSkillBuilder: (params: PhilSkillBuilderParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('skill_builder', params)),
    philExpenseCategorize: (params: PhilExpenseCategorizeParams): Promise<ApiResponse> =>
      api.invoke(PHIL_SUPABASE_FUNCTION, buildPhilCommitInvokeArgs('expense_categorize', params)),
  };
  return {
    ...methods,
    /** @deprecated Temporary bridge aliases for Slice 2 (`src/features/phil`) callers. */
    philV3GrantApprove: methods.philGrantApprove,
    philV3GrantSubmit: methods.philGrantSubmit,
    philV3GrantOutcome: methods.philGrantOutcome,
    philV3MissionSeed: methods.philMissionSeed,
    philV3MissionEdit: methods.philMissionEdit,
    philV3SkillBuilder: methods.philSkillBuilder,
    philV3ExpenseCategorize: methods.philExpenseCategorize,
  };
}

/** @deprecated Temporary bridge aliases for Slice 2 (`src/features/phil`) callers. */
export const buildPhilV3CommitInvokeArgs = buildPhilCommitInvokeArgs;
export const readPhilV3CommitOutcome = readPhilCommitOutcome;
export type PhilV3CommitKind = PhilCommitKind;
export type PhilV3CommitOutcome = PhilCommitOutcome;
export type PhilV3FunctionType = PhilFunctionType;
export type PhilV3GrantOutcomeVerdict = PhilGrantOutcomeVerdict;
export type PhilV3MissionEditSection = PhilMissionEditSection;
