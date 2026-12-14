/**
 * list_active_monitors: read active standing watches and org automation guardrails.
 *
 * Gives Phil read-side visibility into `phil_monitors` and `phil_org_guardrails`
 * through the validated `liveStores.ts` seam (`createLiveMonitorWatchSource` and
 * `loadLiveOrgGuardrails`) so Phil can answer what watches are running, whether
 * automation is paused, and resolve the exact `monitorId` before staging
 * `retire_monitor_commit` or checking duplicates before `stage_monitor_commit`.
 *
 * Zero `any`, zero raw table queries, zero dashes.
 */

import {
  createLiveMonitorWatchSource,
  type LiveStoresDbClient,
  loadLiveOrgGuardrails,
} from '../../actorBridge/liveStores.ts';
import { MONITOR_SOURCE_STREAMS, type MonitorSourceStream } from '../../monitors/mod.ts';
import { clampLimit } from './helpers.ts';
import type { Capability, CapabilityHandler } from './types.ts';

const VALID_SOURCE_STREAMS: ReadonlySet<string> = new Set(MONITOR_SOURCE_STREAMS);

const listActiveMonitorsHandler: CapabilityHandler = async (args, ctx) => {
  const callerScope = String(ctx.callerScope ?? '');
  if (callerScope === 'donor_portal' || callerScope === 'public') {
    return {
      ok: false,
      error: 'list_active_monitors is restricted to authenticated workspace members',
    };
  }

  const nonprofitId = typeof ctx.nonprofitId === 'string' ? ctx.nonprofitId.trim() : '';
  if (!nonprofitId) {
    return { ok: false, error: 'nonprofitId required' };
  }

  let streamFilter: MonitorSourceStream | null = null;
  if (args.sourceStream !== undefined && args.sourceStream !== null) {
    if (typeof args.sourceStream !== 'string') {
      return { ok: false, error: 'sourceStream must be a string' };
    }
    const normalized = args.sourceStream.trim().toLowerCase();
    if (normalized.length > 0) {
      if (!VALID_SOURCE_STREAMS.has(normalized)) {
        return {
          ok: false,
          error: `sourceStream must be one of: ${MONITOR_SOURCE_STREAMS.join(', ')}`,
        };
      }
      streamFilter = normalized as MonitorSourceStream;
    }
  }

  const limit = clampLimit(args.limit, 1, 50, 20);
  const now = new Date();
  const liveDb = ctx.db as unknown as LiveStoresDbClient;
  const watchSource = createLiveMonitorWatchSource(liveDb);

  let activeRows;
  let guardrails;
  try {
    [activeRows, guardrails] = await Promise.all([
      watchSource.listActiveMonitors(nonprofitId, now),
      loadLiveOrgGuardrails(liveDb, nonprofitId),
    ]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load active monitors';
    return { ok: false, error: message };
  }

  const filtered = streamFilter
    ? activeRows.filter((row) => row.sourceStream === streamFilter)
    : activeRows;

  const monitors = filtered.slice(0, limit).map((row) => ({
    id: row.id,
    title: row.title,
    sourceStream: row.sourceStream,
    approvalLevel: row.level,
    coalesceWindowSeconds: row.coalesceWindowSeconds,
    expiresAt: row.expiresAt,
    allowedActions: row.allowedActions ? [...row.allowedActions] : [],
    instructions: row.instructions,
    predicate: row.predicate,
    createdAt: row.createdAt ?? null,
  }));

  return {
    ok: true,
    data: {
      nonprofitId,
      count: monitors.length,
      orgAutomationGuardrails: {
        paused: guardrails.paused,
        autoEnabled: guardrails.autoEnabled,
        autoMaxAmountCents: guardrails.autoMaxAmountCents,
        allowExternalSendAuto: guardrails.allowExternalSendAuto,
      },
      monitors,
    },
    provenance: { source: 'phil_monitors', asOf: now.toISOString() },
  };
};

const listActiveMonitors: Capability = {
  name: 'list_active_monitors',
  description:
    'Use when the user asks what standing watches or monitors are active, whether ' +
    'organization automation is paused or capped, or asks to pause, cancel, stop, or ' +
    'retire a standing watch by name or stream. Always call list_active_monitors first ' +
    'to look up the exact monitor id (monitorId) before calling retire_monitor_commit, ' +
    'and call it before stage_monitor_commit when checking whether an equivalent watch ' +
    'already exists. Returns active monitors (id, title, sourceStream, approvalLevel, ' +
    'coalesceWindowSeconds, expiresAt, allowedActions, instructions, predicate, ' +
    'createdAt) plus orgAutomationGuardrails (paused, autoEnabled, autoMaxAmountCents, ' +
    'allowExternalSendAuto).',
  access: 'read',
  scope: 'workspace',
  domain: 'general',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum active monitors to return (1-50). Default 20.',
        minimum: 1,
        maximum: 50,
      },
      sourceStream: {
        type: 'string',
        description:
          'Optional source stream filter: trail, inbound_email, inbound_sms, connector_sync, case_verification, or schedule.',
        enum: [...MONITOR_SOURCE_STREAMS],
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Active standing monitors and organization automation guardrails.',
    fields: {
      nonprofitId: { type: 'string' },
      count: { type: 'number' },
      orgAutomationGuardrails: { type: 'object' },
      monitors: { type: 'array' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: listActiveMonitorsHandler,
  tags: ['monitors', 'automation', 'governance'],
};

export const MONITOR_READ_CAPABILITIES: readonly Capability[] = Object.freeze([listActiveMonitors]);
