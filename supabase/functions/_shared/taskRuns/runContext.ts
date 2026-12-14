/**
 * What a task run is told about why it is running, and whether a run may go
 * past Suggest (Edge / Deno runtime). Phil always-on program, track B1.
 *
 * APPROVE. Until 2026-10-12 every install not at Suggest wrote a `blocked` run.
 * With `PHIL_TASK_APPROVE` on (DEFAULT OFF) the run goes to `runPhilHeadless`
 * at the install's level, where the ceiling (workspace autonomy, template max,
 * shared-template cap) still decides how far it may go, and at Approve every
 * proposed action is staged for a person. Nothing executes: Auto stages too
 * until its executor lands.
 *
 * TRIGGER. An event run's payload names the first event and how many shared the
 * run (events.ts). The run is told in one plain line so it starts from that
 * record instead of re-deriving what happened. Unknown or malformed trigger
 * payloads add nothing. No `any`, no em dashes.
 */

export const PHIL_TASK_APPROVE_FLAG = 'PHIL_TASK_APPROVE' as const;

export function isTaskApproveEnabled(
  read: (key: string) => string | undefined = (k) => Deno.env.get(k),
): boolean {
  const raw = read(PHIL_TASK_APPROVE_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

const WHAT_HAPPENED: Readonly<Record<string, string>> = {
  'gift.received': 'a gift arrived',
  'team.member_joined': 'a new team member joined',
  'event.rsvp_received': 'someone RSVPed to an event',
  'event.ended': 'an event ended',
  'fund.restriction_expiring': 'a restricted fund is close to its expiry date',
  'grant.deadline_approaching': 'a grant deadline is coming up',
  'grant.report_due': 'a grant report is coming due',
};

const SAFE_ID = /^[A-Za-z0-9_.:-]{1,80}$/;

function rec(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** One line telling the run what started it, or null for a scheduled or Run now run. */
export function triggerLine(payload: Record<string, unknown>): string | null {
  const trigger = rec(payload.trigger);
  if (!trigger) return null;
  const event = typeof trigger.event === 'string' ? trigger.event : '';
  const what = WHAT_HAPPENED[event];
  if (!what) return null;
  const count =
    typeof trigger.count === 'number' && trigger.count > 1 ? Math.floor(trigger.count) : 1;
  const type = typeof trigger.aggregateType === 'string' ? trigger.aggregateType : '';
  const id = typeof trigger.aggregateId === 'string' ? trigger.aggregateId : '';
  const record = SAFE_ID.test(type) && SAFE_ID.test(id) ? ` The first one is ${type} ${id}.` : '';
  const many = count > 1 ? ` (${count} of these in the last few minutes)` : '';
  return `This run started because ${what}${many}.${record} Start from what just happened.`;
}
