/**
 * Server-side `Auto` ceiling evaluator for task and monitor runs (Edge / Deno).
 *
 * Domain governance fact: an organization's guardrails bound how far automated
 * task or monitor runs may go without a named human approver. Whenever an org
 * is paused (`paused === true`), automated runs halt with `'blocked_paused'`.
 * Whenever a requested `'auto'` run exceeds the org's monetary ceiling or
 * touches sensitive rails (financial disbursements, confidential cases, or
 * unapproved external sends), it deterministically degrades `'auto'` -> `'approve'`
 * with an explicit `downgradeReason`.
 *
 * Pure module. Zero I/O, zero `any`, zero dashes.
 */

import type { TaskLevel } from './types.ts';

export interface OrgAutoGuardrails {
  /** Org-wide circuit breaker. When true, automated runs halt immediately. */
  readonly paused: boolean;
  /** Whether the organization has opted into `auto` execution. */
  readonly autoEnabled: boolean;
  /** Maximum monetary impact in integer cents allowed at `auto` (null allows 0 cents only). */
  readonly autoMaxAmountCents: number | null;
  /** Whether `auto` runs may trigger outbound external sends (email, SMS, webhooks). */
  readonly allowExternalSendAuto: boolean;
}

export const DEFAULT_ORG_AUTO_GUARDRAILS: OrgAutoGuardrails = {
  paused: false,
  autoEnabled: false,
  autoMaxAmountCents: 0,
  allowExternalSendAuto: false,
};

export interface ActionRiskMetadata {
  /** Monetary impact in integer cents, when the action carries a dollar value. */
  readonly amountCents?: number | null;
  /** True when the action sends outbound email, SMS, webhook, or external submission. */
  readonly touchesExternalSend?: boolean;
  /** True when the action reads or writes a confidential / restricted case. */
  readonly touchesConfidentialCase?: boolean;
  /** True when the action initiates, modifies, or releases a financial disbursement. */
  readonly touchesDisbursement?: boolean;
}

export type EffectiveRunLevel = TaskLevel | 'blocked_paused';

export type AutoDowngradeReason =
  | 'guardrails_missing'
  | 'auto_disabled'
  | 'disbursement_requires_approval'
  | 'confidential_case_requires_approval'
  | 'external_send_not_allowed_auto'
  | 'invalid_amount'
  | 'amount_exceeds_auto_ceiling';

export interface EffectiveRunLevelDecision {
  readonly effectiveLevel: EffectiveRunLevel;
  readonly requestedLevel: TaskLevel;
  readonly downgraded: boolean;
  readonly blocked: boolean;
  readonly downgradeReason: AutoDowngradeReason | null;
}

export interface ResolveEffectiveRunLevelInput {
  readonly requestedLevel: TaskLevel;
  readonly guardrails: OrgAutoGuardrails | null | undefined;
  readonly risk?: ActionRiskMetadata;
}

/** Fail-closed parser for untrusted guardrail settings. Never throws or widens permissions. */
export function parseOrgAutoGuardrails(raw: unknown): OrgAutoGuardrails {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_ORG_AUTO_GUARDRAILS;
  }
  const bag = raw as Record<string, unknown>;
  const paused = bag.paused === true;
  const autoEnabled = bag.autoEnabled === true;
  const allowExternalSendAuto = bag.allowExternalSendAuto === true;
  const rawMax = bag.autoMaxAmountCents;
  const autoMaxAmountCents =
    typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 0 ? rawMax : null;
  return {
    paused,
    autoEnabled,
    autoMaxAmountCents,
    allowExternalSendAuto,
  };
}

function degradeToApprove(reason: AutoDowngradeReason): EffectiveRunLevelDecision {
  return {
    effectiveLevel: 'approve',
    requestedLevel: 'auto',
    downgraded: true,
    blocked: false,
    downgradeReason: reason,
  };
}

/**
 * Deterministically resolves the effective execution level for a task or monitor run.
 *
 * Precedence:
 *   1. `guardrails.paused === true` -> `'blocked_paused'` (circuit breaker).
 *   2. `'suggest'` and `'approve'` remain unchanged (never upgraded).
 *   3. `'auto'` degrades to `'approve'` whenever guardrails are absent/disabled,
 *      sensitive rails are touched, or `amountCents` exceeds `autoMaxAmountCents`.
 */
export function resolveEffectiveRunLevel(
  input: ResolveEffectiveRunLevelInput,
): EffectiveRunLevelDecision {
  const { requestedLevel, guardrails, risk } = input;

  if (guardrails?.paused === true) {
    return {
      effectiveLevel: 'blocked_paused',
      requestedLevel,
      downgraded: false,
      blocked: true,
      downgradeReason: null,
    };
  }

  if (requestedLevel !== 'auto') {
    return {
      effectiveLevel: requestedLevel,
      requestedLevel,
      downgraded: false,
      blocked: false,
      downgradeReason: null,
    };
  }

  if (!guardrails) {
    return degradeToApprove('guardrails_missing');
  }
  if (!guardrails.autoEnabled) {
    return degradeToApprove('auto_disabled');
  }
  if (risk?.touchesDisbursement === true) {
    return degradeToApprove('disbursement_requires_approval');
  }
  if (risk?.touchesConfidentialCase === true) {
    return degradeToApprove('confidential_case_requires_approval');
  }
  if (risk?.touchesExternalSend === true && !guardrails.allowExternalSendAuto) {
    return degradeToApprove('external_send_not_allowed_auto');
  }

  if (risk?.amountCents !== undefined && risk.amountCents !== null) {
    const amount = risk.amountCents;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
      return degradeToApprove('invalid_amount');
    }
    if (amount > 0) {
      const cap = guardrails.autoMaxAmountCents;
      if (cap === null || typeof cap !== 'number' || !Number.isFinite(cap) || cap < 0) {
        return degradeToApprove('amount_exceeds_auto_ceiling');
      }
      if (amount > cap) {
        return degradeToApprove('amount_exceeds_auto_ceiling');
      }
    }
  }

  return {
    effectiveLevel: 'auto',
    requestedLevel: 'auto',
    downgraded: false,
    blocked: false,
    downgradeReason: null,
  };
}
