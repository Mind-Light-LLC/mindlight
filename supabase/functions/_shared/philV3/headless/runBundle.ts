/**
 * Phil headless run: ONE approval for a run that proposes several actions
 * (Edge / Deno runtime). Phil v1 program, slice 3 (workstream B), decision
 * 2026-10-08 "one approval per run".
 *
 * WHY. The approve path runs one action per `phil_work_items` row, so a run
 * that staged one row per action asked the person to approve the same run N
 * times. This writes ONE `pending_approval` row for the run instead, carrying
 * every action it proposed, in order, each in exactly the shape the bridge
 * would have written for it on its own (`buildStagedWorkItemRow`), so the
 * executor that later runs the bundle can hand each action to the path that
 * already runs it, where the write gate checks it again.
 *
 * STAGE, NEVER EXECUTE. The row is `pending_approval` and its draft is
 * `executable: false` with `executor: 'run_bundle'`: no surface can run it
 * until a bundle executor exists (a follow-up cell). Approving it before then
 * runs nothing, which is the safe failure.
 *
 * MONEY AND OUTBOUND STAY AT APPROVE. Each carried action records
 * `alwaysApprove`, so no later executor (the Auto executor included) may run
 * such an action without a person deciding.
 *
 * FAIL-SOFT, like the bridge: every path returns a bounded outcome, never a
 * throw. No `any`. No em dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import {
  buildStagedWorkItemRow,
  fnv1a,
  isUniqueViolation,
  keyedRowFor,
  resolveStagedRoute,
  type StagedWorkItemRow,
  type WorkItemBridgeContext,
  type WorkItemBridgeOutcome,
} from '../agent/workItemBridge.ts';
import { alwaysNeedsApproval } from './headlessForbids.ts';

/** The `draft_action.kind` and `executor` a run bundle carries. */
export const RUN_BUNDLE_KIND = 'phil_task_run_bundle';
export const RUN_BUNDLE_EXECUTOR = 'run_bundle';

const MAX_ACTIONS = 20;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 1200;
const MAX_ASK = 300;

/** The bundle's identity: the org plus the multiset of its actions' own dedupe keys. */
export function runBundleDedupeKey(nonprofitId: string, childKeys: readonly string[]): string {
  const sorted = [...childKeys].sort();
  return `phil:${RUN_BUNDLE_KIND}:${fnv1a(`${nonprofitId}|${sorted.join('|')}`)}`;
}

function childKeyOf(row: StagedWorkItemRow): string {
  const key = (row.trace as { dedupeKey?: unknown }).dedupeKey;
  return typeof key === 'string' ? key : '';
}

function bundleDescription(rows: readonly StagedWorkItemRow[], ctx: WorkItemBridgeContext): string {
  const lines = [`Phil proposes ${rows.length} actions from one scheduled task run.`];
  rows.forEach((row, i) => {
    const intent = String((row.trace as { intent?: unknown }).intent ?? '').trim();
    lines.push(`${i + 1}. ${row.title}${intent ? `: ${intent}` : ''}`);
  });
  const ask = ctx.userMessage.trim().slice(0, MAX_ASK);
  if (ask.length > 0) {
    lines.push(`${ctx.proposer?.askLabel ?? 'Asked'}: "${ask}"`);
  }
  lines.push('Nothing has run, and nothing runs until you approve it.');
  return lines.join('\n').slice(0, MAX_DESCRIPTION);
}

/**
 * The one row for a run, PURE. Null when fewer than two actions are
 * approval-worthy (a single action keeps the one-row-per-action shape) or the
 * org is not verified.
 */
export function buildRunBundleRow(
  actions: readonly TaskActionV1[],
  ctx: WorkItemBridgeContext,
): StagedWorkItemRow | null {
  const rows = actions
    .slice(0, MAX_ACTIONS)
    .map((a) => buildStagedWorkItemRow(a, ctx))
    .filter((r): r is StagedWorkItemRow => r !== null);
  if (rows.length < 2) return null;
  const nonprofitId = rows[0].nonprofit_id;
  const childKeys = rows.map(childKeyOf);
  const groupKey = ctx.groupKey?.trim().slice(0, MAX_TITLE) ?? '';
  const group = groupKey.length > 0 ? { groupKey } : {};
  const origin = ctx.proposer?.origin ?? 'phil_aware_loop';
  const carried = rows.map((row, i) => ({
    ...row.draft_action,
    title: row.title,
    dedupeKey: childKeys[i],
    alwaysApprove: alwaysNeedsApproval(row.capability_key),
  }));
  return {
    nonprofit_id: nonprofitId,
    assistant_key: rows[0].assistant_key,
    conversation_id: rows[0].conversation_id,
    task_id: rows[0].task_id,
    capability_key: RUN_BUNDLE_KIND,
    title: `Approve ${rows.length} actions from a scheduled task`.slice(0, MAX_TITLE),
    description: bundleDescription(rows, ctx),
    status: 'pending_approval',
    priority: 'normal',
    draft_action: {
      kind: RUN_BUNDLE_KIND,
      nonprofitId,
      executable: false,
      executor: RUN_BUNDLE_EXECUTOR,
      actions: carried,
    },
    approval_route: {
      origin,
      mode: 'human_approval_required',
      executor: RUN_BUNDLE_EXECUTOR,
      actionCount: rows.length,
      capabilityKeys: rows.map((r) => r.capability_key),
      ...group,
    },
    trace: {
      origin,
      dedupeKey: runBundleDedupeKey(nonprofitId, childKeys),
      actions: rows.map((r) => r.trace),
      userMessage: ctx.userMessage.trim().slice(0, 600),
      stagedAt: new Date().toISOString(),
      ...group,
    },
    requested_by: rows[0].requested_by,
    observed_clock: rows[0].observed_clock,
  };
}

/**
 * The named approver for the bundle: only when every carried capability
 * resolves to the SAME person. Any disagreement or failure leaves the bundle
 * unrouted, so the tier floor decides, exactly as an unrouted item does today.
 */
async function unanimousRoute(
  row: StagedWorkItemRow,
  ctx: WorkItemBridgeContext,
): Promise<{ approvalRoute: Record<string, unknown>; escalationAt: string } | null> {
  const keys = [...new Set((row.approval_route.capabilityKeys as string[]) ?? [])];
  const now = new Date();
  const routes = await Promise.all(
    keys.map((key) => resolveStagedRoute(ctx, row.nonprofit_id, key, now)),
  );
  if (routes.length === 0 || routes.some((r) => r === null)) return null;
  const resolved = routes as Array<NonNullable<(typeof routes)[number]>>;
  const approver = resolved[0].approvalRoute.approverProfileId;
  if (resolved.some((r) => r.approvalRoute.approverProfileId !== approver)) {
    return null;
  }
  const escalationAt = resolved.map((r) => r.escalationAt).sort()[0];
  return {
    approvalRoute: { ...resolved[0].approvalRoute, capabilityKey: null },
    escalationAt,
  };
}

function rowIdOf(row: unknown): string {
  if (row === null || typeof row !== 'object') return '';
  const { id } = row as { id?: unknown };
  return typeof id === 'string' ? id : '';
}

/**
 * Write the ONE `pending_approval` row for a run, unless an identical bundle is
 * already pending. Never throws.
 */
export async function recordRunBundle(
  actions: readonly TaskActionV1[],
  ctx: WorkItemBridgeContext,
): Promise<WorkItemBridgeOutcome> {
  const row = buildRunBundleRow(actions, ctx);
  if (!row) return { status: 'skipped', reason: 'no_org' };
  const dedupeKey = String((row.trace as { dedupeKey: string }).dedupeKey);
  try {
    const routed = await unanimousRoute(row, ctx);
    if (routed) {
      row.approval_route = { ...row.approval_route, ...routed.approvalRoute };
      row.escalation_at = routed.escalationAt;
    }
    const keyed = await keyedRowFor(ctx, row.nonprofit_id);
    if (keyed && 'error' in keyed) return { status: 'failed', reason: keyed.error };
    // The first receipt of this same step: report it as this step's row, as a replay would.
    if (keyed?.exists) return { status: 'queued', workItemId: keyed.id, dedupeKey };
    if (keyed) row.id = keyed.id;
    const existing = await ctx.capabilityContext.db
      .from('phil_work_items')
      .select('id')
      .eq('nonprofit_id', row.nonprofit_id)
      .eq('capability_key', RUN_BUNDLE_KIND)
      .eq('status', 'pending_approval')
      .contains('trace', { dedupeKey })
      .limit(1);
    if (existing.error) {
      return { status: 'failed', reason: 'dedupe_read_failed' };
    }
    const foundId = rowIdOf(Array.isArray(existing.data) ? existing.data[0] : null);
    if (foundId.length > 0) {
      return { status: 'duplicate', workItemId: foundId, dedupeKey };
    }
    const inserted = await ctx.capabilityContext.db
      .from('phil_work_items')
      .insert(row)
      .select('id')
      .single();
    if (inserted.error) {
      if (row.id && isUniqueViolation(inserted.error)) {
        return { status: 'queued', workItemId: row.id, dedupeKey };
      }
      return { status: 'failed', reason: 'insert_failed' };
    }
    const id = rowIdOf(inserted.data);
    if (id.length === 0) {
      return { status: 'failed', reason: 'insert_returned_no_id' };
    }
    return { status: 'queued', workItemId: id, dedupeKey };
  } catch {
    return { status: 'failed', reason: 'unexpected_error' };
  }
}
