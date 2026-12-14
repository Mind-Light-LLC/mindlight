/**
 * The approval notice sweep's reads and writes, over a SERVICE-ROLE client
 * (Edge / Deno). The rules are in `plan.ts`; the order is in `sweep.ts`.
 *
 * Tables, attested live 2026-12-01 (`schema-attestation.md` in this cell's plan):
 *   - `phil_work_items`: the pending rows and their route and window.
 *   - `nonprofit_team`: active members, `profile_id` is the person to reach.
 *   - `phil_notifications`: the person's inbox, unique on
 *     (nonprofit_id, user_id, dedupe_key); `source_kind` allows 'work_item'.
 *   - `phil_governance_events`: the honest record of an item nobody can reach,
 *     and of a window that closed.
 * Delivery beyond the inbox goes through the existing `phil_notify` job
 * (`enqueueNotify`), which owns consent, quiet hours and the daily cap.
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { enqueueNotify } from '../philNotify/notifyStore.ts';
import type { PendingItem, PlannedEvent, PlannedNotice, TeamMember } from './plan.ts';

export type NoticeWrite = { outcome: 'written'; id: string } | { outcome: 'duplicate' | 'failed' };

export interface ApprovalNoticeStore {
  loadPendingItems(limit: number): Promise<PendingItem[]>;
  loadActiveMembers(nonprofitIds: readonly string[]): Promise<TeamMember[]>;
  /** `${userId}|${dedupeKey}` for every notice already written about these items. */
  loadWrittenNoticeKeys(workItemIds: readonly string[]): Promise<Set<string>>;
  /** `${workItemId}|${actionName}` for every event already recorded about these items. */
  loadWrittenEventKeys(workItemIds: readonly string[]): Promise<Set<string>>;
  insertNotice(notice: PlannedNotice): Promise<NoticeWrite>;
  appendEvent(event: PlannedEvent): Promise<boolean>;
  enqueueDelivery(
    scope: { nonprofitId: string; userId: string },
    noticeId: string,
    runAfter: Date,
  ): Promise<'queued' | 'duplicate' | 'failed'>;
}

const EVENT_ACTIONS = ['work_item_approver_unreachable', 'work_item_escalated'] as const;

export const noticeWriteKey = (userId: string, dedupeKey: string): string =>
  `${userId}|${dedupeKey}`;
export const eventWriteKey = (workItemId: string, actionName: string): string =>
  `${workItemId}|${actionName}`;

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const rec = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const rowsOf = (data: unknown): Record<string, unknown>[] =>
  Array.isArray(data)
    ? data.flatMap((r) => {
        const row = rec(r);
        return row ? [row] : [];
      })
    : [];

export function createSupabaseApprovalNoticeStore(client: SupabaseClient): ApprovalNoticeStore {
  return {
    async loadPendingItems(limit) {
      const { data, error } = await client
        .from('phil_work_items')
        .select('id, nonprofit_id, title, approval_route, escalation_at')
        .eq('status', 'pending_approval')
        .order('created_at', { ascending: true })
        .limit(limit);
      if (error) throw new Error(`phil_work_items read failed: ${error.message}`);
      return rowsOf(data).flatMap((r) => {
        const id = str(r.id);
        const org = str(r.nonprofit_id);
        if (!id || !org) return [];
        return [
          {
            id,
            nonprofit_id: org,
            title: str(r.title),
            approval_route: rec(r.approval_route),
            escalation_at: str(r.escalation_at),
          },
        ];
      });
    },

    async loadActiveMembers(nonprofitIds) {
      if (nonprofitIds.length === 0) return [];
      const { data, error } = await client
        .from('nonprofit_team')
        .select('id, nonprofit_id, profile_id, role, operator_role')
        .in('nonprofit_id', [...nonprofitIds])
        .eq('status', 'active');
      if (error) throw new Error(`nonprofit_team read failed: ${error.message}`);
      return rowsOf(data).flatMap((r) => {
        const id = str(r.id);
        const org = str(r.nonprofit_id);
        if (!id || !org) return [];
        return [
          {
            id,
            nonprofit_id: org,
            profile_id: str(r.profile_id),
            role: str(r.role),
            operator_role: str(r.operator_role),
          },
        ];
      });
    },

    async loadWrittenNoticeKeys(workItemIds) {
      if (workItemIds.length === 0) return new Set();
      // Deleted notices count as written: a person who dismissed one is not re-told.
      const { data, error } = await client
        .from('phil_notifications')
        .select('user_id, dedupe_key')
        .eq('source_kind', 'work_item')
        .in('source_id', [...workItemIds]);
      if (error) throw new Error(`phil_notifications read failed: ${error.message}`);
      return new Set(
        rowsOf(data).flatMap((r) => {
          const user = str(r.user_id);
          const key = str(r.dedupe_key);
          return user && key ? [noticeWriteKey(user, key)] : [];
        }),
      );
    },

    async loadWrittenEventKeys(workItemIds) {
      if (workItemIds.length === 0) return new Set();
      const { data, error } = await client
        .from('phil_governance_events')
        .select('target_id, action_name')
        .eq('target_type', 'phil_work_items')
        .in('target_id', [...workItemIds])
        .in('action_name', [...EVENT_ACTIONS]);
      if (error) throw new Error(`phil_governance_events read failed: ${error.message}`);
      return new Set(
        rowsOf(data).flatMap((r) => {
          const target = str(r.target_id);
          const action = str(r.action_name);
          return target && action ? [eventWriteKey(target, action)] : [];
        }),
      );
    },

    async insertNotice(n) {
      const { data, error } = await client
        .from('phil_notifications')
        .insert({
          nonprofit_id: n.nonprofitId,
          user_id: n.userId,
          source_kind: 'work_item',
          source_id: n.workItemId,
          dedupe_key: n.dedupeKey,
          title: n.title,
          body: n.body,
          urgency: n.urgency,
          link_path: n.linkPath,
        })
        .select('id')
        .single();
      if (error) return { outcome: error.code === '23505' ? 'duplicate' : 'failed' };
      const id = str(rec(data)?.id);
      return id ? { outcome: 'written', id } : { outcome: 'failed' };
    },

    async appendEvent(e) {
      const { error } = await client.from('phil_governance_events').insert({
        nonprofit_id: e.nonprofitId,
        assistant_key: 'phil',
        actor_id: null,
        action_name: e.actionName,
        target_type: 'phil_work_items',
        target_id: e.workItemId,
        route_snapshot: e.routeSnapshot,
        payload: e.payload,
      });
      return !error;
    },

    enqueueDelivery: (scope, noticeId, runAfter) =>
      enqueueNotify(client, scope, noticeId, runAfter),
  };
}
