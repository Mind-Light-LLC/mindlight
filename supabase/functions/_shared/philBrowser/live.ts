/**
 * Live dependencies for a browser task (cell G4) over a SERVICE-ROLE client.
 * Edge / Deno. No `any`, no em dashes.
 *
 * Flag: PHIL_BROWSER_JOBS_ENABLED, default off. Approver: the existing
 * resolver (philApproverResolver.ts, T408 window from philNamedApprover.ts).
 * Metering: the shared Phil meter `claim_agent_credit` with action
 * `phil_browser_task`, so a browser task counts against the plan's Phil
 * allowance; a separate per-tier browser cap needs its own column and RPC (a
 * migration cell) once cost per task is measured. Notices: `phil_notifications`
 * plus the `phil_notify` delivery job when PHIL_NOTIFY is on.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { stableHashJson } from '../auditLogWrite.ts';
import { claimAgentCredit } from '../claimAgentCredit.ts';
import { resolveApprover } from '../philApproverResolver.ts';
import { escalationAtFor } from '../philNamedApprover.ts';
import { isNotifyEnabled } from '../philNotify/notifyPolicy.ts';
import { enqueueNotify } from '../philNotify/notifyStore.ts';
import { uuidFromKey } from '../taskRuns/steps.ts';
import type { BrowserTaskDeps } from './deps.ts';
import { createLiveBrowserTableIngester } from './ingestExtractedTablesLive.ts';
import { AOR_CAPABILITY, GRANTS_LEAD_CAPABILITY, type RouteResolution } from './records.ts';
import { createRunnerCall } from './runnerClient.ts';
import { createBrowserTaskStore } from './store.ts';
import { type ApproverRole, BROWSER_TASK_METER_ACTION, PHIL_BROWSER_JOBS_FLAG } from './types.ts';
import { createVaultCredentialResolver } from './vault.ts';

export function isBrowserJobsEnabled(
  read: (key: string) => string | undefined = (k) => Deno.env.get(k),
): boolean {
  const raw = read(PHIL_BROWSER_JOBS_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

async function routeWindowHours(
  db: SupabaseClient,
  nonprofitId: string,
  capabilityKey: string,
): Promise<unknown> {
  const { data } = await db
    .from('org_capability_routes')
    .select('metadata')
    .eq('nonprofit_id', nonprofitId)
    .eq('capability_key', capabilityKey)
    .limit(1);
  const first: unknown = Array.isArray(data) ? data[0] : null;
  const metadata =
    first && typeof first === 'object' ? (first as { metadata?: unknown }).metadata : null;
  return metadata && typeof metadata === 'object'
    ? ((metadata as { window_hours?: unknown }).window_hours ?? null)
    : null;
}

function capabilityFor(role: ApproverRole): string {
  return role === 'aor' ? AOR_CAPABILITY : GRANTS_LEAD_CAPABILITY;
}

/**
 * The named approver for a portal draft. Grants lead: the `grants.submission`
 * route, else the operator-role fallback, else unrouted (tier floor), exactly
 * as staged Phil items route today. AOR: only a configured `grants.aor` route
 * names one; anything else refuses, because a federal submission is the AOR's.
 */
export function createRouteResolver(db: SupabaseClient): BrowserTaskDeps['resolveRoute'] {
  return async ({ nonprofitId, requestedBy, approverRole, now }): Promise<RouteResolution> => {
    const capabilityKey = capabilityFor(approverRole);
    const resolution = await resolveApprover(db, {
      nonprofitId,
      capabilityKey,
      requestedByProfileId: requestedBy,
    });
    if (resolution.kind !== 'resolved') {
      return approverRole === 'aor'
        ? { kind: 'refused', code: 'no_aor_route' }
        : { kind: 'unrouted' };
    }
    if (approverRole === 'aor' && resolution.via !== 'capability_route') {
      return { kind: 'refused', code: 'no_aor_route' };
    }
    const windowHours = await routeWindowHours(db, nonprofitId, capabilityKey);
    return {
      kind: 'routed',
      approverProfileId: resolution.approverProfileId,
      escalationAt: escalationAtFor(now, windowHours),
      approvalRoute: {
        approverTeamMemberId: resolution.approverTeamMemberId,
        approverProfileId: resolution.approverProfileId,
        approverRole: resolution.approverRole,
        portalApproverRole: approverRole,
        via: resolution.via,
        capabilityKey,
        requiresApproval: true,
        resolvedAt: now.toISOString(),
        route: resolution.routeSnapshot,
      },
    };
  };
}

export function createLiveBrowserTaskDeps(db: SupabaseClient): BrowserTaskDeps {
  return {
    enabled: () => isBrowserJobsEnabled(),
    store: createBrowserTaskStore(db),
    resolveRoute: createRouteResolver(db),
    meter: async ({ nonprofitId, actorId }) => {
      const quota = await claimAgentCredit(db, {
        nonprofitId,
        actorId,
        actionName: BROWSER_TASK_METER_ACTION,
        assistantKey: 'phil',
      });
      return { allowed: quota.allowed };
    },
    resolveCredential: createVaultCredentialResolver(db),
    runner: createRunnerCall(),
    deliverNotice: async (nonprofitId, userId, noticeId) => {
      if (!isNotifyEnabled()) return;
      const queued = await enqueueNotify(db, { nonprofitId, userId }, noticeId, new Date());
      if (queued === 'failed') console.warn('[phil-browser] notice delivery not queued');
    },
    ingestTables: createLiveBrowserTableIngester(db),
    newSessionId: () => crypto.randomUUID(),
    itemIdFor: uuidFromKey,
    hash: stableHashJson,
    log: (event, fields) =>
      console.log(JSON.stringify({ scope: 'phil-browser', event, ...fields })),
  };
}
