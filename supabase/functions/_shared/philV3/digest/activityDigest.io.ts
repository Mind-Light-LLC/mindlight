/**
 * The reads behind `get_activity_digest` (Edge / Deno runtime): ten small,
 * concurrent queries, each filtered by the session's org, bounded by
 * `ACTIVITY_DIGEST_LIMITS.readLimit`, and fail-soft (a failed read contributes
 * nothing and the digest still answers). Grants, Phil and teammate reads live
 * here; the money, programs and events reads in `activityDigestRecords.io.ts`.
 *
 * Pass the caller's RLS-scoped client (`readClient`), the same rule as
 * `phil/lib/caseDeskPort.ts`: the policies on each table decide what comes back,
 * and a service-role client is not a substitute. On top of RLS, a workspace the
 * asker may not see (`query.readable`, from their record access) is never
 * queried at all, so gifts and transactions never reach a volunteer.
 *
 * Schema attested in `.claude/plans/phil-activity-digest-tool/schema-attestation.md`.
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  ACTIVITY_DIGEST_LIMITS,
  type ActivityDigestPort,
  type ActivityDigestQuery,
  DEADLINE_LOOKAHEAD_DAYS,
  type DigestEventRow,
  type DigestGiftRow,
  type DigestMilestoneRow,
  type DigestRaw,
  type DigestSectionRow,
  type DigestStampedRow,
  type DigestTransactionRow,
  type DigestWorkItemRow,
} from './activityDigest.port.ts';
import {
  type Ctx,
  DAY_MS,
  readEvents,
  readGifts,
  readLapsedSeries,
  readServices,
  readTransactions,
  type Row,
  settle,
  skip,
  str,
  strOrNull,
} from './activityDigestRecords.io.ts';

const SECTION_COLUMNS = 'id, title, status, assignee_id, approved_by, approved_at, updated_at';
const WORK_ITEM_COLUMNS = 'id, title, requested_by, created_at, executed_at';

function section(r: Row): DigestSectionRow {
  return {
    id: str(r.id),
    title: str(r.title),
    status: str(r.status),
    assigneeId: strOrNull(r.assignee_id),
    approvedBy: strOrNull(r.approved_by),
    approvedAt: strOrNull(r.approved_at),
    updatedAt: str(r.updated_at),
  };
}

function workItem(r: Row): DigestWorkItemRow {
  return {
    id: str(r.id),
    title: str(r.title),
    requestedBy: strOrNull(r.requested_by),
    createdAt: str(r.created_at),
    executedAt: strOrNull(r.executed_at),
  };
}

function readSections(c: Ctx) {
  return settle(
    () =>
      c.client
        .from('grant_application_sections')
        .select(SECTION_COLUMNS)
        .eq('nonprofit_id', c.org)
        .is('deleted_at', null)
        .gte('updated_at', c.since)
        .order('updated_at', { ascending: false })
        .limit(c.limit),
    section,
  );
}

function readWaitingSections(c: Ctx, userId: string) {
  return settle(
    () =>
      c.client
        .from('grant_application_sections')
        .select(SECTION_COLUMNS)
        .eq('nonprofit_id', c.org)
        .eq('assignee_id', userId)
        .eq('status', 'in_review')
        .is('deleted_at', null)
        .order('updated_at', { ascending: true })
        .limit(c.limit),
    section,
  );
}

function readDeadlines(c: Ctx, nowAt: Date) {
  const dueBy = new Date(nowAt.getTime() + DEADLINE_LOOKAHEAD_DAYS * DAY_MS);
  return settle(
    () =>
      c.client
        .from('grant_milestones')
        .select('id, title, due_date, owner_id')
        .eq('nonprofit_id', c.org)
        .is('deleted_at', null)
        .in('status', ['open', 'in_progress', 'blocked'])
        .gte('due_date', c.now.slice(0, 10))
        .lte('due_date', dueBy.toISOString().slice(0, 10))
        .order('due_date', { ascending: true })
        .limit(c.limit),
    (r): DigestMilestoneRow | null =>
      str(r.due_date)
        ? {
            id: str(r.id),
            title: str(r.title),
            dueDate: str(r.due_date),
            ownerId: strOrNull(r.owner_id),
          }
        : null,
  );
}

function readApprovals(c: Ctx, userId: string) {
  return settle(
    () =>
      c.client
        .from('phil_work_items')
        .select(WORK_ITEM_COLUMNS)
        .eq('nonprofit_id', c.org)
        .eq('assigned_to', userId)
        .eq('status', 'pending_approval')
        .order('created_at', { ascending: true })
        .limit(c.limit),
    workItem,
  );
}

function readExecuted(c: Ctx) {
  return settle(
    () =>
      c.client
        .from('phil_work_items')
        .select(WORK_ITEM_COLUMNS)
        .eq('nonprofit_id', c.org)
        .eq('status', 'executed')
        .gte('executed_at', c.since)
        .order('executed_at', { ascending: false })
        .limit(c.limit),
    workItem,
  );
}

async function readTeammates(c: Ctx, ids: readonly string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const roster = await settle(
    () =>
      c.client
        .from('nonprofit_team')
        .select('profile_id, full_name')
        .eq('nonprofit_id', c.org)
        .in('profile_id', [...ids])
        .limit(c.limit),
    (r) => {
      const id = strOrNull(r.profile_id);
      const name = strOrNull(r.full_name);
      return id && name ? { id, name: name.trim() } : null;
    },
  );
  const names: Record<string, string> = {};
  for (const member of roster.rows) names[member.id] = member.name;
  return names;
}

export function createActivityDigestReads(client: SupabaseClient): ActivityDigestPort {
  return {
    async load(query: ActivityDigestQuery): Promise<DigestRaw> {
      const { readable, userId } = query;
      const c: Ctx = {
        client,
        org: query.nonprofitId,
        userId,
        since: query.since.toISOString(),
        now: query.now.toISOString(),
        limit: ACTIVITY_DIGEST_LIMITS.readLimit,
      };
      const grants = readable.has('grants');
      const phil = readable.has('phil');
      const [sections, waitingSections, deadlines, approvals, executed] = await Promise.all([
        grants ? readSections(c) : skip<DigestSectionRow>(),
        grants && userId ? readWaitingSections(c, userId) : skip<DigestSectionRow>(),
        grants ? readDeadlines(c, query.now) : skip<DigestMilestoneRow>(),
        phil && userId ? readApprovals(c, userId) : skip<DigestWorkItemRow>(),
        phil ? readExecuted(c) : skip<DigestWorkItemRow>(),
      ]);
      const [gifts, lapsedSeries, transactions, services, events] = await Promise.all([
        readable.has('donors') ? readGifts(c) : skip<DigestGiftRow>(),
        readable.has('donors') ? readLapsedSeries(c) : skip<DigestStampedRow>(),
        readable.has('financials') ? readTransactions(c) : skip<DigestTransactionRow>(),
        readable.has('programs') ? readServices(c) : skip<DigestStampedRow>(),
        readable.has('events') ? readEvents(c, query.now) : skip<DigestEventRow>(),
      ]);
      const named = [
        ...sections.rows.flatMap((s) => [s.assigneeId, s.approvedBy]),
        ...approvals.rows.map((w) => w.requestedBy),
        ...executed.rows.map((w) => w.requestedBy),
        ...services.rows.map((s) => s.by),
      ].filter((id): id is string => typeof id === 'string' && id !== userId);
      const teammates = await readTeammates(c, [...new Set(named)].slice(0, c.limit));
      return {
        sections,
        waitingSections,
        deadlines,
        approvals,
        executed,
        gifts,
        lapsedSeries,
        transactions,
        services,
        events,
        teammates,
      };
    },
  };
}
