/**
 * ===========================================================================
 * WORKSPACE SETUP: TYPES AND NEXT-STEP SELECTORS
 * ===========================================================================
 *
 * Mirrors `public.workspace_setup` (migrations 20260804160000, 20261030050035,
 * and 20261118232700). Types verified against live prod, not read from
 * `src/types/supabase.ts`: `nonprofit_id` is TEXT because `nonprofits.id` is
 * TEXT.
 *
 * The selectors live here, apart from data access, because they hold the
 * behavioral rules of guided setup and must be testable with no client and no
 * network: given a ladder, which single step does Phil raise next, and how
 * progress splits across Day 1, Day 7, and Day 30 horizons.
 */

/** What the step costs the organization. Determines how Phil asks, not whether he may. */
export type WorkspaceSetupCost = 'derived' | 'owner_knowledge' | 'credential';

export type WorkspaceSetupStatus = 'pending' | 'active' | 'waiting' | 'done' | 'skipped';

/**
 * The channel that completed a step (migration 20261030050035). The web wizard
 * and Phil over iMessage share one ladder, and each says "you did this by text"
 * or "on the web" instead of asking again. An allowlist on the database side;
 * a third channel is a migration, never a free string.
 */
export type WorkspaceSetupChannel = 'web' | 'imessage';

/** Implementation horizon bucket on `public.workspace_setup`. */
export type WorkspaceSetupHorizon = 'day_1' | 'day_7' | 'day_30';

export interface WorkspaceSetupRow {
  id: string;
  nonprofit_id: string;
  step_key: string;
  sort_index: number;
  cost: WorkspaceSetupCost;
  status: WorkspaceSetupStatus;
  /** Workspace tab id this step brings to life, so the payoff can be named concretely. */
  unlocks: string | null;
  delegated_to_email: string | null;
  delegated_at: string | null;
  completed_at: string | null;
  /**
   * Null until the step completes. Optional on the type so fixtures written
   * before the column existed still compile; a live row always carries it.
   */
  completed_via?: WorkspaceSetupChannel | null;
  /** Implementation horizon (`day_1` default in Postgres). Optional for legacy fixtures. */
  horizon?: WorkspaceSetupHorizon;
  assigned_to_profile_id?: string | null;
  due_at?: string | null;
  nudge_count?: number;
  last_nudged_at?: string | null;
  evidence_ref?: Record<string, unknown> | null;
  detail: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/** A step is finished, one way or another, and must never be raised again. */
export function isSettled(row: Pick<WorkspaceSetupRow, 'status'>): boolean {
  return row.status === 'done' || row.status === 'skipped';
}

/**
 * The single step Phil raises next, or null when there is nothing to ask.
 *
 * Three rules, and the second is the one the whole design rests on:
 *
 * 1. An already-active step wins. If a step was raised and not resolved, Phil
 *    continues it rather than starting a new one, so leaving mid-step and coming
 *    back lands you where you were instead of somewhere new.
 * 2. A `waiting` step is NOT raised. It has been delegated to someone else, and
 *    re-asking the person who already said "our bookkeeper has that" is the
 *    single most annoying thing this system could do. It is skipped over, and the
 *    ladder continues past it, so one outstanding delegation never blocks setup.
 * 3. Otherwise the lowest `sort_index` step that is not settled.
 *
 * Returns null when every step is settled or waiting, which is the quiet state:
 * Phil says nothing about setup at all.
 */
export function selectNextSetupStep(rows: readonly WorkspaceSetupRow[]): WorkspaceSetupRow | null {
  const ordered = [...rows].sort((a, b) => a.sort_index - b.sort_index);
  const active = ordered.find((row) => row.status === 'active');
  if (active) return active;
  return ordered.find((row) => row.status === 'pending') ?? null;
}

/**
 * Next actionable step for a specific viewer (`profileId`), or null when quiet.
 *
 * Prioritizes active or pending steps explicitly assigned to `profileId`, then
 * falls back to unassigned active or pending steps in `sort_index` order. Steps
 * assigned to another profile or parked in `waiting` are skipped.
 */
export function selectNextStepForAssignee(
  rows: readonly WorkspaceSetupRow[],
  profileId?: string | null,
): WorkspaceSetupRow | null {
  const normalizedProfileId = profileId?.trim() || null;
  if (normalizedProfileId) {
    const assignedToCaller = rows.filter(
      (row) => row.assigned_to_profile_id === normalizedProfileId,
    );
    const nextAssigned = selectNextSetupStep(assignedToCaller);
    if (nextAssigned) return nextAssigned;
  }
  const unassigned = rows.filter((row) => !row.assigned_to_profile_id);
  return selectNextSetupStep(unassigned);
}

/** Steps handed to someone else and not yet returned, so Phil can report on them. */
export function selectWaitingSteps(rows: readonly WorkspaceSetupRow[]): WorkspaceSetupRow[] {
  return [...rows]
    .filter((row) => row.status === 'waiting')
    .sort((a, b) => a.sort_index - b.sort_index);
}

/**
 * Ladder progress as a completed count over a total, for the progress hairline.
 * `skipped` counts as settled: a step the org opted out of is not outstanding
 * work, and showing it as incomplete forever would make the track never fill.
 */
export function setupProgress(rows: readonly WorkspaceSetupRow[]): {
  settled: number;
  total: number;
} {
  return { settled: rows.filter(isSettled).length, total: rows.length };
}

/**
 * Ladder progress bucketed across `day_1`, `day_7`, and `day_30`.
 * Rows omitting `horizon` (pre-migration fixtures) default to `day_1` to match
 * the Postgres column default.
 */
export function setupProgressByHorizon(
  rows: readonly WorkspaceSetupRow[],
): Record<WorkspaceSetupHorizon, { settled: number; total: number }> {
  const summary: Record<WorkspaceSetupHorizon, { settled: number; total: number }> = {
    day_1: { settled: 0, total: 0 },
    day_7: { settled: 0, total: 0 },
    day_30: { settled: 0, total: 0 },
  };
  for (const row of rows) {
    const horizon: WorkspaceSetupHorizon = row.horizon ?? 'day_1';
    const bucket = summary[horizon];
    bucket.total += 1;
    if (isSettled(row)) {
      bucket.settled += 1;
    }
  }
  return summary;
}

/**
 * ===========================================================================
 * CONNECTOR -> LADDER RUNG
 * ===========================================================================
 *
 * Which credential rung a finished connector actually settles. This is the
 * INVERSE of the Edge's `providerForSetupStep`, and the two exist separately
 * because the runtimes cannot import each other; the tests on both sides pin
 * the same pairs so a one-sided edit is loud.
 *
 * Completing a connect is the ONLY thing that legitimately marks a credential
 * rung `done`. `useSetupStepAction` deliberately marks it `active` on click,
 * because a click is an intention and the connector reporting back is the fact.
 *
 * Categories come from `src/config/integrations/connectorRows.ts`, which is the
 * catalog of record. The omissions are deliberate rather than oversights:
 *
 * - `paypal` does not settle `enable_giving`. That rung is about the giving rail
 *   this product runs, which is Stripe Connect; a PayPal link imports donations
 *   somebody else already took.
 * - `billcom` and `expensify` are `accounting` in the catalog but neither one is
 *   a general ledger, so connecting them does not answer "where are your books".
 * - `hubspot` is catalogued `marketing`, not `crm`, so it does not settle the
 *   donor CRM rung even though it holds contacts.
 *
 * An unmapped provider returns null and nothing is written, which is the correct
 * outcome: a connector with no rung has simply not finished a setup step.
 */
const SETUP_STEP_BY_CONNECTOR: Readonly<Record<string, string>> = {
  plaid: 'connect_bank',
  quickbooks: 'connect_accounting',
  financialedge: 'connect_accounting',
  stripe: 'enable_giving',
  salesforce: 'connect_donor_crm',
  bloomerang: 'connect_donor_crm',
  donorperfect: 'connect_donor_crm',
  littlegreenlight: 'connect_donor_crm',
  blackbaud: 'connect_donor_crm',
  neoncrm: 'connect_donor_crm',
  kindful: 'connect_donor_crm',
};

/**
 * The `workspace_setup.step_key` a connected provider settles, or null when the
 * provider maps to no rung. Case and whitespace tolerant because the status feed
 * echoes whatever the connector row stored.
 */
export function setupStepKeyForConnector(provider: string | null | undefined): string | null {
  const key = (provider ?? '').trim().toLowerCase();
  if (!key) return null;
  return SETUP_STEP_BY_CONNECTOR[key] ?? null;
}
