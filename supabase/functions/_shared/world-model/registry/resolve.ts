/**
 * Capability resolution — query, filter, and invoke the catalog.
 *
 * Key functions:
 *   filterByScope(max) — returns capabilities at or below a band
 *   invoke(name, args, ctx) — execute a capability with validation
 *   resolveCapabilities(filter) — AND-filter the catalog
 */

import type {
  Capability,
  CapabilityContext,
  CapabilityFilter,
  CapabilityResult,
  CapabilityScope,
} from './types.ts';
import { SCOPE_ORDER } from './types.ts';
import { CAPABILITY_CATALOG } from './catalog.ts';
import { validateInput } from './validateInput.ts';
import {
  chargeEgress,
  egressRefusalMessage,
  isEgressExhausted,
  seedDailyEgressFromAuditLogs,
} from './egressBudget.ts';
import { buildCapabilityRecord, recordAction } from './actionRecord.ts';

/**
 * Filter capabilities to those at or below a maximum scope band.
 * E.g., filterByScope('workspace') returns both 'public' and 'workspace',
 * but NOT 'staff'. This is what prevents a public surface from ever seeing
 * workspace capabilities.
 */
export function filterByScope(
  maxScope: CapabilityScope,
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): Capability[] {
  const maxOrder = SCOPE_ORDER[maxScope];
  return catalog.filter((cap) => SCOPE_ORDER[cap.scope] <= maxOrder);
}

/**
 * Invoke a capability by name with validation, scope re-check, and
 * null-nonprofitId rejection.
 *
 * SECURITY: This is the backstop, not the primary control. The caller
 * must verify the actor's membership of ctx.nonprofitId before calling invoke.
 *
 * Steps:
 *   0. Egress breaker: refuse BEFORE the query if this turn is already spent
 *   1. Lookup capability by name → error if unknown
 *   2. Scope re-check: cap.scope must be <= ctx.callerScope
 *   3. Null-nonprofitId rejection for workspace/staff capabilities
 *   4. Input validation against cap.input schema
 *   5. Execute handler
 *   6. Charge the result to the turn's data-egress budget
 *
 * Steps 0 and 6 are the cumulative read ceiling. They live HERE, rather than in
 * each handler, because this is the only line every capability passes through:
 * a ceiling enforced per handler is a ceiling the thirty-fourth handler forgets.
 * See `egressBudget.ts` for why the existing per-call payload cap does not
 * already cover this.
 */
export async function invoke(
  name: string,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): Promise<CapabilityResult> {
  // 0. Egress breaker. Once a turn has spent its read budget every further
  //    capability is refused HERE, before the handler and therefore before the
  //    database, so a tripped turn stops costing queries as well as stopping the
  //    leak. Checked ahead of the name lookup on purpose: an unknown capability
  //    on a spent turn should still report the spent turn, not send the model
  //    hunting for a better verb name.
  if (isEgressExhausted(ctx.egress)) {
    // Not attributed: the turn's FIRST over-budget call is already recorded as
    // `refused` at step 7, and recording every subsequent short-circuit would
    // bury that one finding under a loop's worth of identical rows.
    return { ok: false, error: egressRefusalMessage(ctx.egress!) };
  }

  // 1. Lookup
  const cap = catalog.find((c) => c.name === name);
  if (!cap) {
    return { ok: false, error: `Unknown capability: ${name}` };
  }

  // 1b. Record access. A person whose seat does not cover this capability's
  //     records is refused HERE, before validation and before the database, so
  //     no path into the registry (a tool, structural grounding, a sub-agent)
  //     can read past the app's own access rule. The refusal never says
  //     whether any record exists.
  const refusal = ctx.recordGuard?.(cap) ?? null;
  if (refusal) {
    return { ok: false, error: refusal };
  }

  // 2. Scope re-check
  const capOrder = SCOPE_ORDER[cap.scope];
  const callerOrder = SCOPE_ORDER[ctx.callerScope];
  if (capOrder > callerOrder) {
    return {
      ok: false,
      error: `Scope violation: ${name} requires "${cap.scope}" but caller has "${ctx.callerScope}"`,
    };
  }

  // 3. Null-nonprofitId rejection for workspace capabilities (tenant-scoped).
  //    Staff capabilities operate at the platform level — no nonprofitId required.
  if (cap.scope === 'workspace' && !ctx.nonprofitId) {
    return {
      ok: false,
      error: `${name} requires a nonprofitId (scope: ${cap.scope})`,
    };
  }

  // 4. Input validation
  const validation = validateInput(args, cap.input);
  if (validation.ok === false) {
    return { ok: false, error: validation.error };
  }

  // 4b. Rolling twenty-four-hour user and organization egress budget.
  //     Seeded at most once per turn from `phil_audit_logs` before the first
  //     handler touches the database. If prior turns already exhausted the
  //     daily ceiling (or if the audit query fails closed under contention),
  //     refuse before running the handler and attribute the refusal.
  if (ctx.egress && !ctx.egress.dailySeeded && ctx.nonprofitId) {
    await seedDailyEgressFromAuditLogs(ctx.db, ctx.egress, {
      nonprofitId: ctx.nonprofitId,
      userId: ctx.userId,
      capabilityName: name,
    });
    if (isEgressExhausted(ctx.egress)) {
      const refusedRecord = buildCapabilityRecord(name, ctx, 'refused', { rows: 0 });
      if (refusedRecord) {
        await recordAction(ctx.db as unknown as Parameters<typeof recordAction>[0], refusedRecord);
      }
      return { ok: false, error: egressRefusalMessage(ctx.egress) };
    }
  }

  // 5. Execute handler
  let result: CapabilityResult;
  try {
    result = await cap.handler(validation.args, ctx);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Handler error: ${message}` };
  }

  // 6. Charge the rows this read actually pulled out of the database.
  //
  //    Only successful reads are charged: a failed handler returned no rows, and
  //    charging errors would let a broken capability spend a turn's budget on
  //    nothing. When the charge crosses a ceiling the DATA IS DISCARDED rather
  //    than returned with a warning attached, because a budget that hands over
  //    the rows it just objected to has not bounded anything.
  let egressRefused = false;
  let rowsRead: number | undefined;
  if (result.ok && ctx.egress) {
    const charge = chargeEgress(ctx.egress, name, result.data);
    rowsRead = charge.rows;
    if (!charge.allowed) {
      egressRefused = true;
      result = { ok: false, error: charge.reason ?? egressRefusalMessage(ctx.egress) };
    }
  }

  // 7. Attribute it. Recorded AFTER the read, and never allowed to block it: a
  //    read that already returned rows cannot be un-returned by failing to log
  //    it, so refusing here would trade a real outage for no security. The write
  //    path gets the opposite treatment (`recordBeforeMutation`), and the
  //    asymmetry is the point. See actionRecord.ts.
  //
  //    Refusals are recorded too. A blocked action is evidence a control fired,
  //    and a log containing only successes cannot be told apart from a control
  //    that never ran.
  const record = buildCapabilityRecord(
    name,
    ctx,
    egressRefused ? 'refused' : result.ok ? 'ok' : 'error',
    rowsRead === undefined ? undefined : { rows: rowsRead },
  );
  if (record) {
    // Deliberately not awaited into the caller's critical path beyond this
    // point, but awaited here so a fake client in tests observes it and so the
    // Edge isolate cannot be torn down mid-insert.
    await recordAction(ctx.db as unknown as Parameters<typeof recordAction>[0], record);
  }

  return result;
}

/**
 * Resolve capabilities matching all filter criteria (AND logic).
 */
export function resolveCapabilities(
  filter: CapabilityFilter,
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): Capability[] {
  return catalog.filter((cap) => {
    if (filter.access && cap.access !== filter.access) return false;
    if (filter.scope && cap.scope !== filter.scope) return false;
    if (filter.domain && cap.domain !== filter.domain) return false;
    if (filter.requiresAuth !== undefined && cap.preconditions.requiresAuth !== filter.requiresAuth)
      return false;
    if (filter.tags && filter.tags.length > 0) {
      const capTags = cap.tags || [];
      if (!filter.tags.every((t) => capTags.includes(t))) return false;
    }
    return true;
  });
}

/**
 * Look up a single capability by name.
 */
export function getCapabilityByName(
  name: string,
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): Capability | null {
  return catalog.find((c) => c.name === name) ?? null;
}

/**
 * Get all unique domain values present in the catalog.
 */
export function listCapabilityDomains(
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): string[] {
  const domains = new Set(catalog.map((c) => c.domain));
  return [...domains].sort();
}

/**
 * Get all unique tags present in the catalog.
 */
export function listCapabilityTags(catalog: readonly Capability[] = CAPABILITY_CATALOG): string[] {
  const tags = new Set<string>();
  for (const cap of catalog) {
    for (const tag of cap.tags || []) {
      tags.add(tag);
    }
  }
  return [...tags].sort();
}
