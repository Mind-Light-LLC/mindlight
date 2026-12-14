/**
 * The approval notice sweep (Edge / Deno). Run every outbox drain
 * (`outbox-dispatcher`, pg_cron), so an item staged by any path (the chat
 * bridge, a headless run, a grant RFP stage) reaches its approver within one
 * drain, and a window that closes reaches the rest of the approver floor.
 *
 * Order: read the pending items and their orgs' active members, plan
 * (`plan.ts`), drop what was already written, then write. The inbox row always
 * goes in: it is the record, silent, and needs no consent. Text and email are a
 * `phil_notify` job, queued only while `PHIL_NOTIFY` is on, which then applies
 * the person's consent, quiet hours and daily cap.
 *
 * One notice per item per state per person, one event per item per action:
 * keys are read first, and the unique index catches a race. A failed write is
 * counted and retried on the next drain. No `any`, no em dashes.
 */

import { isNotifyEnabled } from '../philNotify/notifyPolicy.ts';
import { planApprovalNotices, type TeamMember } from './plan.ts';
import { type ApprovalNoticeStore, eventWriteKey, noticeWriteKey } from './store.ts';

/** Items read per sweep. Oldest first, so a backlog drains in order. */
const SWEEP_BATCH = 200;

export interface ApprovalSweepSummary {
  items: number;
  noticesWritten: number;
  noticesAlreadyWritten: number;
  noticesFailed: number;
  deliveriesQueued: number;
  eventsWritten: number;
  eventsFailed: number;
}

export interface ApprovalSweepDeps {
  store: ApprovalNoticeStore;
  now?: () => Date;
  externalDeliveryEnabled?: () => boolean;
}

export async function sweepApprovalNotices(deps: ApprovalSweepDeps): Promise<ApprovalSweepSummary> {
  const now = deps.now?.() ?? new Date();
  const external = (deps.externalDeliveryEnabled ?? isNotifyEnabled)();
  const summary: ApprovalSweepSummary = {
    items: 0,
    noticesWritten: 0,
    noticesAlreadyWritten: 0,
    noticesFailed: 0,
    deliveriesQueued: 0,
    eventsWritten: 0,
    eventsFailed: 0,
  };

  const items = await deps.store.loadPendingItems(SWEEP_BATCH);
  summary.items = items.length;
  if (items.length === 0) return summary;

  const orgs = [...new Set(items.map((i) => i.nonprofit_id))];
  const ids = items.map((i) => i.id);
  const [members, writtenNotices, writtenEvents] = await Promise.all([
    deps.store.loadActiveMembers(orgs),
    deps.store.loadWrittenNoticeKeys(ids),
    deps.store.loadWrittenEventKeys(ids),
  ]);
  const byOrg = new Map<string, TeamMember[]>();
  for (const m of members) byOrg.set(m.nonprofit_id, [...(byOrg.get(m.nonprofit_id) ?? []), m]);

  const plan = planApprovalNotices(items, byOrg, now);

  for (const notice of plan.notices) {
    if (writtenNotices.has(noticeWriteKey(notice.userId, notice.dedupeKey))) {
      summary.noticesAlreadyWritten += 1;
      continue;
    }
    const wrote = await deps.store.insertNotice(notice);
    if (wrote.outcome === 'duplicate') {
      summary.noticesAlreadyWritten += 1;
      continue;
    }
    if (wrote.outcome !== 'written') {
      summary.noticesFailed += 1;
      continue;
    }
    summary.noticesWritten += 1;
    if (!external) continue;
    const scope = { nonprofitId: notice.nonprofitId, userId: notice.userId };
    if ((await deps.store.enqueueDelivery(scope, wrote.id, now)) === 'queued') {
      summary.deliveriesQueued += 1;
    }
  }

  for (const event of plan.events) {
    if (writtenEvents.has(eventWriteKey(event.workItemId, event.actionName))) continue;
    if (await deps.store.appendEvent(event)) summary.eventsWritten += 1;
    else summary.eventsFailed += 1;
  }

  return summary;
}
