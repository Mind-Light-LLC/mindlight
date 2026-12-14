/**
 * Governed `phil_work_items` proposal builders for staging and retiring
 * parameterized tenant monitors (Edge / Deno).
 *
 * Enforces acting-user standing (active/approved seat in the same org, non-read-only
 * role) and refuses `auto` level when external sends are requested unless org
 * guardrails enable `autoEnabled` and `allowExternalSendAuto`, or when sensitive
 * rails (disbursements, confidential cases) are touched.
 *
 * Pure module. Zero I/O, zero `any`, zero dashes.
 */

import type { OrgAutoGuardrails } from '../taskRuns/autoCeiling.ts';
import { parseMonitorSpec } from './schema.ts';
import type { MonitorStatus, MonitorValidationIssue, ValidatedMonitorSpec } from './types.ts';

const MONITOR_ORIGIN = 'phil_parameterized_monitor' as const;
const ACTIVE_SEATS: ReadonlySet<string> = new Set(['active', 'approved']);
const READ_ONLY_ROLES: ReadonlySet<string> = new Set([
  'auditor',
  'outside_auditor',
  'viewer',
  'read_only',
]);
const EXTERNAL_SEND_EXACT: ReadonlySet<string> = new Set([
  'send_email',
  'send_sms',
  'issue_donation_acknowledgment',
  'resident_send_verify_link',
  'grant_submit',
  'outbound_webhook',
  'webhook_dispatch',
]);
const DISBURSEMENT_EXACT: ReadonlySet<string> = new Set([
  'disbursement_create',
  'disbursement_release',
  'disbursement_approve',
  'payment_release',
]);

export type MonitorSeatStatus = 'active' | 'approved' | 'pending' | 'revoked' | 'inactive';
export type MonitorPriority = 'normal' | 'high' | 'urgent';

export interface MonitorActorStanding {
  readonly userId: string;
  readonly nonprofitId: string;
  readonly seatStatus: MonitorSeatStatus;
  readonly role: string;
}

export interface MonitorWorkItemProposal {
  readonly id: string;
  readonly nonprofit_id: string;
  readonly assistant_key: 'phil';
  readonly capability_key: 'phil_monitor_stage' | 'phil_monitor_retire';
  readonly title: string;
  readonly description: string;
  readonly status: 'pending_approval';
  readonly priority: MonitorPriority;
  readonly requested_by: string;
  readonly draft_action: Readonly<Record<string, unknown>>;
  readonly approval_route: {
    readonly origin: typeof MONITOR_ORIGIN;
    readonly mode: 'human_approval_required';
    readonly targetSeat: 'operations' | 'leadership';
  };
  readonly trace: {
    readonly origin: typeof MONITOR_ORIGIN;
    readonly dedupeKey: string;
    readonly actorUserId: string;
    readonly actorRole: string;
    readonly stagedAt: string;
  };
}

export interface StageMonitorProposalInput {
  readonly nonprofitId: string;
  readonly actor: MonitorActorStanding;
  readonly spec: unknown;
  readonly now: Date;
  readonly guardrails?: OrgAutoGuardrails | null;
  readonly touchesExternalSend?: boolean;
  readonly touchesConfidentialCase?: boolean;
  readonly touchesDisbursement?: boolean;
}

export type StageMonitorProposalResult =
  | {
      readonly ok: true;
      readonly dedupeKey: string;
      readonly spec: ValidatedMonitorSpec;
      readonly workItem: MonitorWorkItemProposal;
    }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly issues?: readonly MonitorValidationIssue[];
    };

export interface RetireMonitorProposalInput {
  readonly nonprofitId: string;
  readonly actor: MonitorActorStanding;
  readonly monitor: {
    readonly id: string;
    readonly nonprofitId: string;
    readonly title: string;
    readonly status: MonitorStatus;
  };
  readonly reason?: string;
  readonly now: Date;
}

export type RetireMonitorProposalResult =
  | { readonly ok: true; readonly dedupeKey: string; readonly workItem: MonitorWorkItemProposal }
  | { readonly ok: false; readonly code: string; readonly message: string };

export function isExternalSendAction(actionKey: string): boolean {
  const k = actionKey.trim().toLowerCase();
  return (
    EXTERNAL_SEND_EXACT.has(k) ||
    k.startsWith('send_') ||
    k.startsWith('outbound_') ||
    k.startsWith('external_')
  );
}

function isDisbursementAction(actionKey: string): boolean {
  const k = actionKey.trim().toLowerCase();
  return DISBURSEMENT_EXACT.has(k) || k.startsWith('disbursement_');
}

function sanitizeCopy(text: string): string {
  return text
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object')
    return JSON.stringify(value === undefined ? null : value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** Deterministic 128-bit FNV-1a mix formatted as an RFC 9562 v8 UUID. */
export function deterministicMonitorUuid(key: string): string {
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const bytes = new TextEncoder().encode(key);
  for (let s = 0; s < seeds.length; s += 1) {
    let h = seeds[s] >>> 0;
    for (let i = 0; i < bytes.length; i += 1) {
      h ^= (bytes[i] + s * 31) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    seeds[s] = h >>> 0;
  }
  const hex = seeds
    .map((w) => w.toString(16).padStart(8, '0'))
    .join('')
    .split('');
  hex[12] = '8';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

function checkActorStanding(
  actor: MonitorActorStanding,
  nonprofitId: string,
): { ok: true; userId: string; role: string } | { ok: false; code: string; message: string } {
  const orgId = nonprofitId.trim();
  const userId = actor.userId?.trim() ?? '';
  const actorOrg = actor.nonprofitId?.trim() ?? '';
  const role = actor.role?.trim().toLowerCase() ?? '';
  if (!orgId || !userId || !actorOrg || !role) {
    return {
      ok: false,
      code: 'invalid_actor',
      message: 'Actor identity, org, and role are required',
    };
  }
  if (actorOrg !== orgId) {
    return {
      ok: false,
      code: 'cross_org_forbidden',
      message: 'Actor does not belong to target nonprofit',
    };
  }
  if (!ACTIVE_SEATS.has(actor.seatStatus)) {
    return {
      ok: false,
      code: 'actor_not_active_member',
      message: 'Only active or approved members may stage monitor changes',
    };
  }
  if (READ_ONLY_ROLES.has(role)) {
    return { ok: false, code: 'actor_role_read_only', message: `Role '${role}' is read-only` };
  }
  return { ok: true, userId, role };
}

export function buildStageMonitorProposal(
  input: StageMonitorProposalInput,
): StageMonitorProposalResult {
  const standing = checkActorStanding(input.actor, input.nonprofitId);
  if (!standing.ok) return standing;
  if (input.guardrails?.paused === true) {
    return {
      ok: false,
      code: 'org_automation_paused',
      message: 'Organization automation is currently paused',
    };
  }
  const parsed = parseMonitorSpec(input.spec);
  if (!parsed.ok) {
    const first = parsed.issues[0];
    return {
      ok: false,
      code: first?.code ?? 'invalid_spec',
      message: first?.message ?? 'Invalid spec',
      issues: parsed.issues,
    };
  }
  const { spec } = parsed;
  if (spec.expiresAt !== null && Date.parse(spec.expiresAt) <= input.now.getTime()) {
    return {
      ok: false,
      code: 'monitor_already_expired',
      message: 'Monitor expiresAt must be in the future',
    };
  }

  const externalRequested =
    input.touchesExternalSend === true || spec.allowedActions.some(isExternalSendAction);
  const disbursementRequested =
    input.touchesDisbursement === true || spec.allowedActions.some(isDisbursementAction);
  if (spec.level === 'auto') {
    if (disbursementRequested) {
      return {
        ok: false,
        code: 'disbursement_auto_forbidden',
        message: 'Disbursement monitors cannot use auto level',
      };
    }
    if (input.touchesConfidentialCase === true) {
      return {
        ok: false,
        code: 'confidential_case_auto_forbidden',
        message: 'Confidential case monitors cannot use auto level',
      };
    }
    if (
      externalRequested &&
      !(input.guardrails?.autoEnabled === true && input.guardrails?.allowExternalSendAuto === true)
    ) {
      return {
        ok: false,
        code: 'external_send_auto_forbidden',
        message: 'Auto level with external sends requires org guardrails',
      };
    }
    if (
      input.guardrails !== undefined &&
      input.guardrails !== null &&
      !input.guardrails.autoEnabled
    ) {
      return {
        ok: false,
        code: 'auto_disabled_by_org',
        message: 'Organization guardrails have auto execution disabled',
      };
    }
  }

  const label = sanitizeCopy(spec.title ?? `Monitor ${spec.sourceStream}`).slice(0, 160);
  const digest = stableStringify({
    sourceStream: spec.sourceStream,
    predicate: spec.predicate,
    coalesceWindowSeconds: spec.coalesceWindowSeconds,
    expiresAt: spec.expiresAt,
    level: spec.level,
    allowedActions: spec.allowedActions,
  });
  const dedupeKey = `phil_monitor:stage:${input.nonprofitId.trim()}:${deterministicMonitorUuid(digest)}`;
  const id = deterministicMonitorUuid(dedupeKey);
  const ttlNote = spec.expiresAt ? `Expires ${spec.expiresAt.slice(0, 19)}Z.` : 'No expiry TTL.';
  const coalesceNote =
    spec.coalesceWindowSeconds === 0
      ? 'Immediate dispatch (0s).'
      : `Coalesce ${spec.coalesceWindowSeconds}s.`;

  return {
    ok: true,
    dedupeKey,
    spec,
    workItem: {
      id,
      nonprofit_id: input.nonprofitId.trim(),
      assistant_key: 'phil',
      capability_key: 'phil_monitor_stage',
      title: `Approve monitor: ${label} (${spec.level})`.slice(0, 200),
      description: sanitizeCopy(
        `Stage ${spec.sourceStream} monitor "${label}" at ${spec.level}. ${coalesceNote} ${ttlNote}`,
      ),
      status: 'pending_approval',
      priority: spec.coalesceWindowSeconds === 0 ? 'high' : 'normal',
      requested_by: standing.userId,
      draft_action: {
        kind: 'stage_phil_monitor',
        executable: false,
        autoSend: false,
        touchesExternalSend: externalRequested,
        monitorSpec: spec,
      },
      approval_route: {
        origin: MONITOR_ORIGIN,
        mode: 'human_approval_required',
        targetSeat: spec.level === 'auto' || externalRequested ? 'leadership' : 'operations',
      },
      trace: {
        origin: MONITOR_ORIGIN,
        dedupeKey,
        actorUserId: standing.userId,
        actorRole: standing.role,
        stagedAt: input.now.toISOString(),
      },
    },
  };
}

export function buildRetireMonitorProposal(
  input: RetireMonitorProposalInput,
): RetireMonitorProposalResult {
  const standing = checkActorStanding(input.actor, input.nonprofitId);
  if (!standing.ok) return standing;
  const monitorId = input.monitor.id?.trim() ?? '';
  if (!monitorId)
    return { ok: false, code: 'invalid_monitor_id', message: 'Monitor id is required' };
  if (input.monitor.nonprofitId.trim() !== input.nonprofitId.trim()) {
    return {
      ok: false,
      code: 'cross_org_forbidden',
      message: 'Cannot retire monitor from another nonprofit',
    };
  }
  if (input.monitor.status === 'retired') {
    return { ok: false, code: 'monitor_already_retired', message: 'Monitor is already retired' };
  }
  const cleanTitle = sanitizeCopy(input.monitor.title || monitorId).slice(0, 140);
  const cleanReason = sanitizeCopy(input.reason ?? 'Requested by workspace member').slice(0, 240);
  const dedupeKey = `phil_monitor:retire:${input.nonprofitId.trim()}:${monitorId}`;
  const id = deterministicMonitorUuid(dedupeKey);

  return {
    ok: true,
    dedupeKey,
    workItem: {
      id,
      nonprofit_id: input.nonprofitId.trim(),
      assistant_key: 'phil',
      capability_key: 'phil_monitor_retire',
      title: `Retire monitor: ${cleanTitle}`.slice(0, 200),
      description: sanitizeCopy(
        `Retire monitor "${cleanTitle}" (${monitorId}). Reason: ${cleanReason}.`,
      ),
      status: 'pending_approval',
      priority: 'normal',
      requested_by: standing.userId,
      draft_action: {
        kind: 'retire_phil_monitor',
        executable: false,
        autoSend: false,
        monitorId,
        retireReason: cleanReason,
      },
      approval_route: {
        origin: MONITOR_ORIGIN,
        mode: 'human_approval_required',
        targetSeat: 'operations',
      },
      trace: {
        origin: MONITOR_ORIGIN,
        dedupeKey,
        actorUserId: standing.userId,
        actorRole: standing.role,
        stagedAt: input.now.toISOString(),
      },
    },
  };
}
