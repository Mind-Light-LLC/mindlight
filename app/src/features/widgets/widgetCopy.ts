/**
 * Every sentence the widget grid prints, as pure functions of the view model. Plain
 * words, real numbers, never a placeholder: a card with nothing to say says so.
 */
import type { WidgetTrigger, WidgetTriggerEvent } from '@/lib/widgetDescriptorV1';
import type {
  TaskWidgetView,
  WidgetAllowance,
  WidgetLatestRun,
  WidgetLevel,
  WidgetSource,
} from './widgetTypes';

/** A task at this many units a run is a large task (spec.md, "The Add a task drawer"). */
const LARGE_TASK_UNITS = 4;

export const NOT_RUN_YET = 'Phil has not run this yet';

export function allowanceLine(allowance: WidgetAllowance | null): string | null {
  if (!allowance) return null;
  const { usedUnits, includedUnits, planName } = allowance;
  if (includedUnits === null) {
    const used = `${usedUnits} ${usedUnits === 1 ? 'task' : 'tasks'} used this month`;
    return `${used} · tools are free`;
  }
  const left = Math.max(0, includedUnits - usedUnits);
  const plan = planName ? ` on ${planName}` : '';
  return `${left} of ${includedUnits} tasks left this month${plan} · tools are free`;
}

export function sourceLine(source: WidgetSource): string {
  if (source.kind === 'mind_light') return 'Built by Mind Light';
  if (source.kind === 'your_team') return 'Built by your team';
  return `Shared by ${source.orgName}`;
}

/** "Task · free at Suggest", "Task · uses 1 included task a run", "Task · large, ...". */
export function taskCostLine(task: Pick<TaskWidgetView, 'level' | 'units'>): string {
  if (task.level === 'suggest') return 'Task · free at Suggest';
  const units = `${task.units} included ${task.units === 1 ? 'task' : 'tasks'} a run`;
  return task.units >= LARGE_TASK_UNITS ? `Task · large, uses ${units}` : `Task · uses ${units}`;
}

export const LEVEL_LABEL: Record<WidgetLevel, string> = {
  suggest: 'Suggest',
  approve: 'Approve',
  auto: 'Auto',
};

const EVENT_WORDS: Record<WidgetTriggerEvent, string> = {
  'gift.received': 'when a gift arrives',
  'donor.lapsed': 'when a donor lapses',
  'fund.restriction_expiring': 'when a restricted fund nears its date',
  'grant.deadline_approaching': 'when a grant deadline nears',
  'grant.report_due': 'when a grant report is due',
  'event.rsvp_received': 'when someone RSVPs',
  'event.ended': 'when an event ends',
  'team.member_joined': 'when someone joins the team',
  'map.donor_arrived': 'when a donor arrives from the map',
  'case.intake_submitted': 'when a case intake is submitted',
  'verification.expiring': 'when an eligibility verification nears expiry',
  'verification.proof_completed': 'when verification proof completes',
  'disbursement.proof_locked': 'when a disbursement is proof-locked',
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const isNumber = (part: string): boolean => /^\d+$/.test(part);

/**
 * Five-field cron in plain words, for the shapes a starter task uses. Anything else
 * reads "on a schedule" rather than a guess at what the expression means.
 */
export function scheduleWords(cron: string): string {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return 'on a schedule';
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
  if (!isNumber(minute) || !isNumber(hour) || month !== '*') return 'on a schedule';
  if (dayOfMonth === '*' && dayOfWeek === '*') return 'every day';
  if (dayOfMonth === '*' && isNumber(dayOfWeek)) return `every ${DAY_NAMES[Number(dayOfWeek) % 7]}`;
  if (isNumber(dayOfMonth) && dayOfWeek === '*') {
    return dayOfMonth === '1' ? 'on the 1st of each month' : `monthly on day ${dayOfMonth}`;
  }
  return 'on a schedule';
}

export function whenItRuns(schedule: string | null, trigger: WidgetTrigger | null): string {
  if (schedule) return scheduleWords(schedule);
  if (!trigger) return 'when you run it';
  if ('event' in trigger) return EVENT_WORDS[trigger.event];
  return scheduleWords(trigger.schedule);
}

export function taskMetaLine(task: TaskWidgetView): string {
  return `${sourceLine(task.source)} · ${whenItRuns(task.schedule, task.trigger)}`;
}

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** "today, 6:00 AM", "yesterday, 2:00 AM", "Oct 3". */
export function whenWords(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return 'at an unknown time';
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(at)) / 86_400_000);
  if (days === 0) return `today, ${timeFormat.format(at)}`;
  if (days === 1) return `yesterday, ${timeFormat.format(at)}`;
  return dayFormat.format(at);
}

export function statusLine(run: WidgetLatestRun | null, now: Date = new Date()): string {
  if (!run) return NOT_RUN_YET;
  const when = whenWords(run.finishedAt ?? run.createdAt, now);
  switch (run.status) {
    case 'queued':
      return 'Queued to run';
    case 'running':
      return 'Running now';
    case 'awaiting_approval':
      return `Waiting for your approval since ${when}`;
    case 'delivered':
      return `Last run ${when}`;
    case 'failed':
      return `Last run failed ${when}`;
    case 'blocked':
      return `Last run stopped ${when}: it needs a person`;
    case 'cancelled':
      break;
  }
  return `Last run cancelled ${when}`;
}

/** The result paragraph. Null means the card shows the not-run-yet line instead. */
export function resultText(run: WidgetLatestRun | null): string | null {
  if (!run) return null;
  if (run.summary && run.summary.trim()) return run.summary.trim();
  if (run.status === 'queued' || run.status === 'running') return 'Phil is working on this now.';
  if (run.status === 'delivered') return 'Phil finished this run with nothing to report.';
  if (run.status === 'awaiting_approval') return 'Phil prepared work that needs your approval.';
  return 'This run did not produce a result.';
}

/** The tone a run's state calls for (widgetCardStyles.ts `RunTone`). */
export function runTone(run: WidgetLatestRun | null): 'normal' | 'attention' | 'problem' {
  if (run?.status === 'failed') return 'problem';
  if (run?.status === 'awaiting_approval' || run?.status === 'blocked') return 'attention';
  return 'normal';
}
