import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { orgLocalDate, utcDateOnly } from '@lib/orgLocalDate';
import {
  createDonorFollowUp,
  createDonorInteraction,
  type DonorInteractionKind,
} from '../../../donorActivity';
import {
  cancelDonorPledge,
  createDonorPledge,
  recordPledgePayment,
  type PledgeScheduleLine,
} from '../../../donorPledges';
import {
  bool,
  db,
  done,
  liveValues,
  notFound,
  num,
  oneChanged,
  refuse,
  settle,
  staleRefusal,
  str,
} from './editKit';

/**
 * Client handlers for the Donors edit tools, part two: pledges, automation
 * rules, interactions and follow-ups (PHIL-EDIT-DONORS). They run only after
 * the person approves Phil's card.
 *
 * Pledge writes reuse the Pledges page's own functions (`donorPledges.ts`), so
 * Phil's pledge is the same record a person would make by hand. Those functions
 * address a row by id alone, so each handler first proves the row belongs to
 * this org with an org-scoped read, and checks the stale "from" there.
 *
 * Nothing here sends email or SMS: a follow-up is a task for the person asking,
 * and an interaction is a log line. No `any`, no em dashes.
 */

const INTERACTION_KINDS: readonly DonorInteractionKind[] = [
  'note',
  'call',
  'meeting',
  'email',
  'letter',
  'event',
];
const PRIORITIES = ['low', 'medium', 'high'] as const;
type Priority = (typeof PRIORITIES)[number];
const FREQUENCY_MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function today(): string {
  return orgLocalDate();
}

/** `date` (YYYY-MM-DD) moved forward by whole months, the day clamped to the month. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return utcDateOnly(target);
}

/**
 * An even schedule in whole cents: every line gets the same amount and the
 * last absorbs the remainder, so the lines always add up to the total.
 */
export function evenSchedule(
  total: number,
  count: number,
  firstDue: string,
  everyMonths: number,
): PledgeScheduleLine[] {
  const cents = Math.round(total * 100);
  const each = Math.floor(cents / count);
  return Array.from({ length: count }, (_, i) => ({
    sequenceNumber: i + 1,
    dueDate: addMonths(firstDue, i * everyMonths),
    amount: (i === count - 1 ? cents - each * (count - 1) : each) / 100,
  }));
}

const createPledge: AssistantActionHandler = async (payload, nonprofitId) => {
  const donorName = str(payload, 'donor_name');
  const total = num(payload, 'total_amount');
  if (!donorName) return refuse('A pledge needs the name of who made it.');
  if (total === null || total <= 0) return refuse('A pledge needs a total above zero.');
  const promisedAt = str(payload, 'promised_at') ?? today();
  const firstDue = str(payload, 'first_due_date') ?? promisedAt;
  if (!DATE_ONLY.test(promisedAt) || !DATE_ONLY.test(firstDue)) {
    return refuse('Pledge dates must be written as YYYY-MM-DD.');
  }
  const count = Math.trunc(num(payload, 'installment_count') ?? 1);
  if (count < 1 || count > 60) return refuse('A pledge has between 1 and 60 installments.');
  const everyMonths = FREQUENCY_MONTHS[str(payload, 'frequency') ?? 'monthly'];
  if (!everyMonths) return refuse('Installments can be monthly, quarterly, or yearly.');
  if (Math.round(total * 100) < count) {
    return refuse('Each installment must be at least one cent.');
  }

  const res = await createDonorPledge({
    nonprofitId,
    donorName,
    totalAmount: total,
    promisedAt,
    campaign: str(payload, 'campaign'),
    fund: str(payload, 'fund'),
    installments: evenSchedule(total, count, firstDue, everyMonths),
  });
  if (res.error || !res.data) {
    return refuse(`Could not record the pledge: ${res.error?.message ?? 'no row returned'}`);
  }
  return done(`Pledge from **${donorName}** recorded with ${count} installment(s).`, {
    id: res.data.id,
  });
};

const INSTALLMENT_COLUMNS = { received_amount: 'received_amount' };

const recordInstallment: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'installment_id');
  const amount = num(payload, 'received_amount');
  if (!id) return refuse('Phil needs the installment id to record what came in.');
  if (amount === null || amount < 0) return refuse('The received amount cannot be negative.');
  const receivedOn = str(payload, 'received_on') ?? today();
  if (!DATE_ONLY.test(receivedOn)) {
    return refuse('The received date must be written as YYYY-MM-DD.');
  }
  const read = await settle(
    db()
      .from('pledge_installments')
      .select('id, pledge_id, received_amount')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  const live = liveValues(read, { ...INSTALLMENT_COLUMNS, pledge_id: 'pledge_id' });
  if (!live || typeof live.pledge_id !== 'string') return refuse(notFound('pledge installment'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);

  const res = await recordPledgePayment({
    pledgeId: live.pledge_id,
    installmentId: id,
    amount,
    receivedOn,
  });
  if (res.error) return refuse(`Could not record the installment: ${res.error.message}`);
  return done('The installment was recorded and the pledge total updated.', { id });
};

const PLEDGE_COLUMNS = { status: 'status' };

const cancelPledge: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'pledge_id');
  if (!id) return refuse('Phil needs the pledge id to cancel it.');
  if (str(payload, 'status') !== 'cancelled') return refuse('Phil can only cancel a pledge here.');
  const read = await settle(
    db().from('pledges').select('id, status').eq('id', id).eq('nonprofit_id', nonprofitId).limit(1),
  );
  const live = liveValues(read, PLEDGE_COLUMNS);
  if (!live) return refuse(notFound('pledge'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);
  if (live.status === 'cancelled') return refuse('That pledge is already cancelled.');

  const res = await cancelDonorPledge(id);
  if (res.error) return refuse(`Could not cancel the pledge: ${res.error.message}`);
  return done('The pledge was cancelled. What was received stays on record.', { id });
};

const RULE_COLUMNS = { is_active: 'is_active' };

const setAutomationActive: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'rule_id');
  const isActive = bool(payload, 'is_active');
  if (!id || isActive === null) {
    return refuse('Phil needs the rule and whether to turn it on or off.');
  }
  const read = await settle(
    db()
      .from('donor_automation_rules')
      .select('id, is_active')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  const live = liveValues(read, RULE_COLUMNS);
  if (!live) return refuse(notFound('automation rule'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);
  if (live.is_active === isActive) {
    return refuse(`That rule is already ${isActive ? 'on' : 'off'}, so nothing was changed.`);
  }
  const result = oneChanged(
    await settle(
      db()
        .from('donor_automation_rules')
        .update({ is_active: isActive })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .select('id')
        .maybeSingle(),
    ),
  );
  if (!result.ok) return refuse(`Could not switch the rule: ${result.message}`);
  return done(`The rule is now ${isActive ? 'on' : 'off'}.`, { id });
};

const logInteraction: AssistantActionHandler = async (payload, nonprofitId) => {
  const donorKey = str(payload, 'donor_key');
  if (!donorKey) return refuse('Phil needs the donor to log an interaction.');
  const kindRaw = str(payload, 'kind') ?? 'note';
  const kind = INTERACTION_KINDS.find((k) => k === kindRaw);
  if (!kind) return refuse('That is not an interaction type the workspace knows.');
  const subject = str(payload, 'subject') ?? undefined;
  const body = str(payload, 'body') ?? undefined;
  if (!subject && !body) return refuse('An interaction needs a summary or a note.');
  const occurredRaw = str(payload, 'occurred_at');
  if (occurredRaw && Number.isNaN(Date.parse(occurredRaw))) {
    return refuse('The interaction date could not be read.');
  }
  const res = await createDonorInteraction({
    nonprofit_id: nonprofitId,
    donor_key: donorKey,
    kind,
    occurred_at: occurredRaw ?? undefined,
    subject,
    body,
  });
  if (res.error || !res.data) {
    return refuse(`Could not log the interaction: ${res.error?.message ?? 'no row returned'}`);
  }
  return done('The interaction was logged on the donor timeline.', { id: res.data.id });
};

const createFollowUp: AssistantActionHandler = async (payload, nonprofitId) => {
  const donorKey = str(payload, 'donor_key');
  const title = str(payload, 'title');
  if (!donorKey || !title) return refuse('A follow-up needs the donor and a short title.');
  const priorityRaw = str(payload, 'priority') ?? 'medium';
  const priority: Priority | undefined = PRIORITIES.find((p) => p === priorityRaw);
  if (!priority) return refuse('Priority can be low, medium, or high.');
  const due = str(payload, 'due_date');
  if (due && Number.isNaN(Date.parse(due))) return refuse('The due date could not be read.');
  const res = await createDonorFollowUp({
    nonprofit_id: nonprofitId,
    donor_key: donorKey,
    donor_label: str(payload, 'donor_label') ?? donorKey,
    title,
    body: str(payload, 'body') ?? undefined,
    due_date: due,
    priority,
  });
  if (res.error || !res.data) {
    return refuse(`Could not create the follow-up: ${res.error?.message ?? 'no row returned'}`);
  }
  return done(`Follow-up **${title}** added to your tasks.`, { id: res.data.id });
};

/** Column maps, exported so tests can pin them to the Edge declarations. */
export const PLEDGE_STEWARDSHIP_COLUMN_MAPS = {
  record_pledge_installment: INSTALLMENT_COLUMNS,
  cancel_donor_pledge: PLEDGE_COLUMNS,
  set_donor_automation_active: RULE_COLUMNS,
} as const;

export const pledgeStewardshipHandlers: Record<string, AssistantActionHandler> = {
  create_donor_pledge: createPledge,
  record_pledge_installment: recordInstallment,
  cancel_donor_pledge: cancelPledge,
  set_donor_automation_active: setAutomationActive,
  log_donor_interaction: logInteraction,
  create_donor_follow_up: createFollowUp,
};
