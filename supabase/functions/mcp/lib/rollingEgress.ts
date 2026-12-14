/**
 * Rolling 24-hour egress budget gate for the external `mcp` server.
 *
 * Ensures every MCP capability invocation carries a populated `EgressBudget`
 * seeded against `public.phil_audit_logs` on the service-role client (`25,000`
 * rows/org/24h, `10,000` rows/user/24h) before `invoke()` runs, even if a
 * caller context omitted `ctx.egress`.
 *
 * No `any`. No em dashes.
 */

import {
  createEgressBudget,
  egressRefusalMessage,
  isEgressExhausted,
  seedDailyEgressFromAuditLogs,
} from '../../_shared/world-model/registry/egressBudget.ts';
import type {
  Capability,
  CapabilityContext,
  CapabilityResult,
} from '../../_shared/world-model/registry/types.ts';

export type RunMcpCapability = (
  name: string,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
  catalog: readonly Capability[],
) => Promise<CapabilityResult>;

export async function invokeWithRollingEgressBudget(
  serviceDb: unknown,
  name: string,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
  catalog: readonly Capability[],
  runCapability: RunMcpCapability,
): Promise<CapabilityResult> {
  const nonprofitId = ctx.nonprofitId?.trim() ?? '';
  if (!nonprofitId) {
    return {
      ok: false,
      error: 'No organization in context for MCP egress check.',
    };
  }

  const egress = ctx.egress ?? createEgressBudget();
  if (!egress.dailySeeded) {
    await seedDailyEgressFromAuditLogs(serviceDb, egress, {
      nonprofitId,
      userId: ctx.userId ?? null,
      capabilityName: name,
    });
  }

  if (isEgressExhausted(egress)) {
    return {
      ok: false,
      error: egressRefusalMessage(egress),
    };
  }

  return runCapability(name, args, { ...ctx, egress }, catalog);
}
