/**
 * The plan gate for the REST door: API access comes with Plus and Pro
 * (decided 2026-11-25, D pending a recorded decision id). Wraps the pipeline's
 * caller resolution so the gate runs right after the credential and the
 * organization switch, before owner standing, the rate limit or any capability.
 *
 * The MCP door is deliberately NOT gated here: it has never had a plan gate,
 * and changing that is a separate decision.
 *
 * A plan read that fails is not a yes: it answers 503 and a retry.
 *
 * No `any`. No em dashes.
 */

import { meetsPhilPlanTier, type PhilPlanTier } from '../../_shared/philPlanTier.ts';
import type { McpDeps } from '../../mcp/lib/handler.ts';

export const API_MINIMUM_PLAN: PhilPlanTier = 'plus';

export const PLAN_REQUIRED_MESSAGE =
  'API access comes with the Plus and Pro plans. An owner or admin can upgrade in Settings, Billing.';
export const PLAN_UNAVAILABLE_MESSAGE =
  "Could not confirm this organization's plan right now. Please retry.";

/** Reads the organization's raw plan_type. Throws when the read fails. */
export type ReadPlanType = (nonprofitId: string) => Promise<string | null>;

export function withPlanGate(pipeline: McpDeps, readPlanType: ReadPlanType): McpDeps {
  return {
    ...pipeline,
    resolveCaller: async (req) => {
      const resolution = await pipeline.resolveCaller(req);
      if (!resolution.ok) return resolution;
      const nonprofitId = resolution.caller.nonprofitId.trim();
      if (nonprofitId.length === 0) return resolution;
      let planType: string | null;
      try {
        planType = await readPlanType(nonprofitId);
      } catch {
        return { ok: false, refusal: { status: 503, message: PLAN_UNAVAILABLE_MESSAGE } };
      }
      if (!meetsPhilPlanTier(planType, API_MINIMUM_PLAN)) {
        return { ok: false, refusal: { status: 403, message: PLAN_REQUIRED_MESSAGE } };
      }
      return resolution;
    },
  };
}
