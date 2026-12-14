/**
 * When Phil tells a person about background work, and how (pure). Phil
 * always-on program, track C2 (2026-10-12) + C12 Photon outbound iMessage.
 *
 * DECIDED by Dishant on 2026-10-12: Phil may reach a person in the inbox, by
 * text (iMessage or SMS) and by email, deciding for itself when something is
 * worth it, inside a daily cap and quiet hours in the person's own timezone.
 *
 * WHAT IS WORTH TELLING (`planRunNotice`), for one finished task run:
 *   - it staged work for approval: `action`, or `urgent` when it was started by
 *     a deadline event (a grant deadline, a report coming due, a restricted fund
 *     close to expiry), because waiting a day costs something;
 *   - it ran because something happened (an event trigger) and produced a draft
 *     but staged nothing: `info`, inbox only;
 *   - a scheduled run that staged nothing says nothing: its widget shows it.
 *   - a blocked or failed run says nothing here; the widget carries the reason.
 *
 * WHICH CHANNELS (`channelsFor`): the inbox always, when the person has it on.
 * Text (`imessage` and/or `sms`) only for `action` and `urgent`, email for the
 * same, each only when the person turned it on. Consent and suppression are
 * checked at send time by the delivery job, never here: a preference is a wish,
 * consent is a record.
 *
 * WHEN (`quietUntil`): outside the person's quiet window in their own timezone,
 * and under their daily cap of external sends. Quiet hours defer, they never
 * drop. The inbox ignores both, because a row nobody is pushed about is silent.
 *
 * Behind `PHIL_NOTIFY` (DEFAULT OFF). No I/O. No `any`. No em dashes.
 */

export const PHIL_NOTIFY_FLAG = 'PHIL_NOTIFY' as const;

export type NoticeUrgency = 'info' | 'action' | 'urgent';
export type NoticeChannel = 'inbox' | 'imessage' | 'sms' | 'email';

export function isNotifyEnabled(
  read: (key: string) => string | undefined = (k) => Deno.env.get(k),
): boolean {
  const raw = read(PHIL_NOTIFY_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

/** A person's notification preferences, with the table defaults when they have no row. */
export interface NotifyPrefs {
  inboxEnabled: boolean;
  imessageEnabled?: boolean;
  smsEnabled: boolean;
  emailEnabled: boolean;
  quietStartMinute: number;
  quietEndMinute: number;
  timezone: string;
  dailyCap: number;
}

export const DEFAULT_PREFS: NotifyPrefs = {
  inboxEnabled: true,
  smsEnabled: false,
  emailEnabled: false,
  quietStartMinute: 22 * 60,
  quietEndMinute: 8 * 60,
  timezone: 'America/Los_Angeles',
  dailyCap: 3,
};

export function validTimezone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** Read a `phil_notify_prefs` row, falling back field by field to the defaults. */
export function prefsFromRow(row: Record<string, unknown> | null): NotifyPrefs {
  if (!row) return DEFAULT_PREFS;
  const bool = (key: string, fallback: boolean) =>
    typeof row[key] === 'boolean' ? (row[key] as boolean) : fallback;
  const int = (key: string, fallback: number, max: number) => {
    const v = row[key];
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : fallback;
  };
  const tz = typeof row.timezone === 'string' && validTimezone(row.timezone) ? row.timezone : null;
  const base: NotifyPrefs = {
    inboxEnabled: bool('inbox_enabled', DEFAULT_PREFS.inboxEnabled),
    smsEnabled: bool('sms_enabled', DEFAULT_PREFS.smsEnabled),
    emailEnabled: bool('email_enabled', DEFAULT_PREFS.emailEnabled),
    quietStartMinute: int('quiet_start_minute', DEFAULT_PREFS.quietStartMinute, 1439),
    quietEndMinute: int('quiet_end_minute', DEFAULT_PREFS.quietEndMinute, 1439),
    timezone: tz ?? DEFAULT_PREFS.timezone,
    dailyCap: int('daily_cap', DEFAULT_PREFS.dailyCap, 20),
  };
  if (typeof row.imessage_enabled === 'boolean') {
    base.imessageEnabled = row.imessage_enabled;
  }
  return base;
}

/** Minutes after local midnight, in `timezone`, at `at`. */
export function localMinute(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return (hour % 24) * 60 + minute;
}

/** The local calendar day (YYYY-MM-DD) in `timezone`, for the daily cap. */
export function localDay(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** True inside the quiet window. Start after end wraps midnight; start equal to end is none. */
export function inQuietHours(at: Date, prefs: NotifyPrefs): boolean {
  const { quietStartMinute: start, quietEndMinute: end } = prefs;
  if (start === end) return false;
  const now = localMinute(at, prefs.timezone);
  return start > end ? now >= start || now < end : now >= start && now < end;
}

/** The first minute after `at` outside the quiet window, or `at` itself when not quiet. */
export function quietUntil(at: Date, prefs: NotifyPrefs): Date {
  if (!inQuietHours(at, prefs)) return at;
  const start = Math.floor(at.getTime() / 60_000) * 60_000;
  for (let i = 1; i <= 24 * 60; i += 1) {
    const next = new Date(start + i * 60_000);
    if (!inQuietHours(next, prefs)) return next;
  }
  return at;
}

const DEADLINE_TRIGGERS: ReadonlySet<string> = new Set([
  'grant.deadline_approaching',
  'grant.report_due',
  'fund.restriction_expiring',
]);

export interface FinishedRun {
  runId: string;
  status: string;
  stagedCount: number;
  summary: string;
  /** The widget trigger that started the run, when an event did. */
  triggerEvent: string | null;
  /** The task's title as the person sees it on their grid. */
  taskTitle: string;
}

export interface RunNotice {
  urgency: NoticeUrgency;
  title: string;
  body: string;
  linkPath: string;
  dedupeKey: string;
}

const TITLE_MAX = 140;
const BODY_MAX = 1000;

function clip(text: string, max: number): string {
  const flat = text
    .replace(/\u2014|\u2013/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}.`;
}

/** What to tell the run's owner, or null when the run is not worth a notice. */
export function planRunNotice(run: FinishedRun): RunNotice | null {
  if (run.status !== 'delivered') return null;
  const staged = Math.max(0, Math.floor(run.stagedCount));
  if (staged === 0 && !run.triggerEvent) return null;
  const task = clip(run.taskTitle || 'A task', 80);
  const deadline = run.triggerEvent !== null && DEADLINE_TRIGGERS.has(run.triggerEvent);
  const urgency: NoticeUrgency = staged === 0 ? 'info' : deadline ? 'urgent' : 'action';
  const noun = staged === 1 ? 'item' : 'items';
  const title =
    staged === 0
      ? `${task} has a new draft for you`
      : `${task} needs your approval on ${staged} ${noun}`;
  return {
    urgency,
    title: clip(title, TITLE_MAX),
    body: clip(run.summary || title, BODY_MAX),
    linkPath: '/dashboard?tab=home',
    dedupeKey: `run:${run.runId}`,
  };
}

/**
 * Always-on variant for Workspace Phil cron schedules: includes scheduled cron
 * runs that delivered a summary with zero staged approvals as `info` (in-app
 * workspace chat / inbox only, never external SMS or email).
 */
export function planAlwaysOnRunNotice(run: FinishedRun): RunNotice | null {
  const standard = planRunNotice(run);
  if (standard) return standard;
  if (run.status !== 'delivered') return null;
  const task = clip(run.taskTitle || 'Scheduled check-in', 80);
  const summary = clip(run.summary || `${task} completed on schedule.`, BODY_MAX);
  if (!summary) return null;
  return {
    urgency: 'info',
    title: clip(task, TITLE_MAX),
    body: summary,
    linkPath: '/dashboard?tab=home',
    dedupeKey: `run:${run.runId}`,
  };
}

/** One background task (`phil_agent_tasks`) that just ended. */
export interface FinishedAgentTask {
  taskId: string;
  status: string;
  title: string;
  summary: string;
  /** Distinct work items the task staged for review. */
  needsReviewCount: number;
  /** Where the person asked to hear about this task: `inbox`, `imessage`, `sms`, `email`. */
  channels: readonly string[];
}

const AGENT_TASK_ENDS: ReadonlySet<string> = new Set(['done', 'failed', 'stopped']);
// `text` is accepted as an alias for whichever texting channel the person has set up.
const AGENT_TASK_PUSH_CHANNELS: ReadonlySet<string> = new Set(['imessage', 'sms', 'text', 'email']);

/**
 * What to tell a person when their background task ends (Phil background tasks, C2). Unlike a
 * widget run, every end is worth a notice: the person started it and walked away. It is `action`
 * when they chose text or email for this task, so `channelsFor` may push it; otherwise `info`,
 * inbox only. Null while the task is still queued or running.
 */
export function planAgentTaskNotice(task: FinishedAgentTask): RunNotice | null {
  if (!AGENT_TASK_ENDS.has(task.status)) return null;
  const name = clip(task.title || 'Your background task', 80);
  const review = Math.max(0, Math.floor(task.needsReviewCount));
  const noun = review === 1 ? 'item' : 'items';
  const title =
    task.status === 'failed'
      ? `${name} did not finish`
      : task.status === 'stopped'
        ? `${name} was stopped`
        : review > 0
          ? `${name} is done and needs your approval on ${review} ${noun}`
          : `${name} is done`;
  const pushed = task.channels.some((c) => AGENT_TASK_PUSH_CHANNELS.has(c));
  return {
    urgency: pushed ? 'action' : 'info',
    title: clip(title, TITLE_MAX),
    body: clip(task.summary || title, BODY_MAX),
    linkPath: `/dashboard?task=${encodeURIComponent(task.taskId)}`,
    dedupeKey: `agent:${task.taskId}`,
  };
}

/** The channels a notice goes to for this person, before consent and caps. */
export function channelsFor(urgency: NoticeUrgency, prefs: NotifyPrefs): NoticeChannel[] {
  const out: NoticeChannel[] = [];
  if (prefs.inboxEnabled) out.push('inbox');
  if (urgency === 'info') return out;
  if (prefs.imessageEnabled) out.push('imessage');
  if (prefs.smsEnabled) out.push('sms');
  if (prefs.emailEnabled) out.push('email');
  return out;
}

/** Whether another external send fits under the person's daily cap. */
export function underDailyCap(sentToday: number, prefs: NotifyPrefs): boolean {
  return sentToday < prefs.dailyCap;
}

const APP_ORIGIN = 'https://mindlight.studio';

/** Canonical workspace URL for a notice's `linkPath`. */
export function workspaceUrlForNotice(linkPath: string): string {
  const path = linkPath.startsWith('/') ? linkPath : '/dashboard?tab=home';
  return `${APP_ORIGIN}${path}`;
}

/** Parse staged item count from a `planRunNotice` title when available. */
export function stagedCountFromNotice(notice: { title: string; urgency?: NoticeUrgency }): number {
  const m = notice.title.match(/\bneeds your approval on (\d+) items?\b/i);
  if (m) return Math.max(0, Number(m[1]));
  return notice.urgency === 'action' || notice.urgency === 'urgent' ? 1 : 0;
}

/** The SMS text message: one line of what, one link. Never more than 300 characters. */
export function smsText(notice: { title: string; linkPath: string }): string {
  const link = workspaceUrlForNotice(notice.linkPath);
  return `Phil: ${clip(notice.title, 300 - link.length - 10)} ${link}`;
}

/** Outbound iMessage bubble text: concise title + summary + mindlight.studio link. */
export function imessageText(notice: { title: string; body?: string; linkPath: string }): string {
  const link = workspaceUrlForNotice(notice.linkPath);
  const lead = clip(notice.title, TITLE_MAX);
  const detail = notice.body ? clip(notice.body, 320) : '';
  if (detail && detail.toLowerCase() !== lead.toLowerCase()) {
    return `Phil: ${lead}. ${detail} ${link}`;
  }
  return `Phil: ${lead} ${link}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The email: subject is the title, body is the summary and one link. */
export function emailContent(notice: { title: string; body: string; linkPath: string }): {
  subject: string;
  html: string;
} {
  const link = workspaceUrlForNotice(notice.linkPath);
  return {
    subject: notice.title,
    html: [
      `<p>${escapeHtml(notice.body)}</p>`,
      `<p><a href="${link}">Open it in Mind Light</a></p>`,
      '<p style="color:#666;font-size:12px">You get this because you turned on email from Phil. You can change it in your notification settings.</p>',
    ].join(''),
  };
}
