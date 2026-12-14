/**
 * Plan-tier autonomy and organization usage gates for `task_run` execution.
 *
 * Aligned with D-2026-11-12a (flat organization-wide pricing, unlimited seats,
 * shared monthly organization Phil usage capacity, retired per-task unit caps):
 *   - Suggest mode (`level === 'suggest'`) is free on all tiers and never gated.
 *   - Standard (`free`, `discovery`): Suggest mode only. Approve and Auto runs
 *     are blocked (`plan_tier_required`).
 *   - Plus (`plus`): Suggest and Approve modes for any task size (`units >= 1`,
 *     including 4+ unit large tasks) with no 15-unit per-task cap. Auto mode is
 *     blocked (`plan_tier_required`).
 *   - Pro / Enterprise (`pro`, `pro_max`, `verified`, `verified_partner`, `os`,
 *     `enterprise`): Suggest, Approve, and Auto modes for any task size.
 *   - Shared monthly organization Phil usage capacity (`orgUsageExhausted`):
 *     blocks metered Approve and Auto runs with `org_usage_capacity_reached`
 *     until the next cycle or a $20/$50/$100 organization usage top-up pack,
 *     while Suggest remains available.
 *
 * Pure module. No `any`, no em dashes.
 */

import type { TaskLevel, TaskRunStore } from './types.ts';

export type TaskTierBlockReason =
  | 'plan_tier_required'
  | 'org_usage_capacity_reached'
  | 'large_task_requires_pro'
  | 'monthly_limit_reached';

export type TaskTierGateVerdict =
  { allowed: true } | { allowed: false; reason: TaskTierBlockReason; summary: string };

export interface TaskTierGateInput {
  level: TaskLevel;
  units: number;
  planType: string | null | undefined;
  usedMonthlyUnits?: number;
  orgUsageExhausted?: boolean;
}

const PRO_OR_ABOVE_PLANS: ReadonlySet<string> = new Set([
  'pro',
  'pro_max',
  'verified',
  'verified_partner',
  'os',
  'enterprise',
]);

export function utcMonthStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export function evaluateTaskRunTierGate(input: TaskTierGateInput): TaskTierGateVerdict {
  if (input.level === 'suggest') {
    return { allowed: true };
  }

  const normalized = (input.planType ?? 'free').trim().toLowerCase();
  const isProOrAbove = PRO_OR_ABOVE_PLANS.has(normalized);
  const isPlus = normalized === 'plus';

  if (input.level === 'auto' && !isProOrAbove) {
    return {
      allowed: false,
      reason: 'plan_tier_required',
      summary:
        'Auto mode requires the Pro or Enterprise plan. Upgrade to Pro ($250/mo) to run tasks automatically, or switch this widget to Suggest or Approve.',
    };
  }

  if (input.level === 'approve' && !isPlus && !isProOrAbove) {
    return {
      allowed: false,
      reason: 'plan_tier_required',
      summary:
        'Approve mode requires the Plus, Pro, or Enterprise plan. Upgrade to Plus ($50/mo) to stage work for one-click approval, or keep this widget at Suggest.',
    };
  }

  if (input.orgUsageExhausted === true) {
    return {
      allowed: false,
      reason: 'org_usage_capacity_reached',
      summary:
        'Monthly organization Phil usage capacity reached. Add a $20, $50, or $100 organization usage top-up pack, or run this widget at Suggest.',
    };
  }

  return { allowed: true };
}

export async function checkStoreTierGate(
  store: Pick<TaskRunStore, 'loadOrgPlan' | 'monthlyCountedUnits'>,
  nonprofitId: string,
  level: TaskLevel,
  units: number,
  now: Date,
): Promise<TaskTierGateVerdict> {
  if (level === 'suggest' || !store.loadOrgPlan) {
    return { allowed: true };
  }
  const planType = await store.loadOrgPlan(nonprofitId);
  const usedMonthlyUnits = store.monthlyCountedUnits
    ? await store.monthlyCountedUnits(nonprofitId, utcMonthStartIso(now))
    : 0;
  return evaluateTaskRunTierGate({ level, units, planType, usedMonthlyUnits });
}
