import type { PhilAgentTask, PhilNotifyPrefs } from '@api';
import type {
  PhilV3BackgroundTaskBlock,
  PhilV3BackgroundTaskChannel,
} from '@/types/philV3Envelope';

/**
 * Pure helpers for the background task card and the running tray. Nothing here reads the
 * network or the clock on its own: every time-dependent answer takes `now`.
 */

/** Where the person turns text and email on. Settings > Notifications. */
export const NOTIFY_SETTINGS_PATH = '/dashboard?tab=settings:notifications';

/** The finished task opens as a result page (cell C5 reads `?task=`). */
export function taskResultPath(taskId: string): string {
  return `/dashboard?task=${encodeURIComponent(taskId)}`;
}

/**
 * What the person picks on the card: one Text chip and one Email chip. Text is not a channel of
 * its own; it becomes the phone channel the person set up (`textChannelFor`).
 */
export type OptionalChannel = 'text' | 'email';
export const OPTIONAL_CHANNELS: readonly OptionalChannel[] = ['text', 'email'];

export const CHOICE_LABEL: Readonly<Record<OptionalChannel, string>> = {
  text: 'Text',
  email: 'Email',
};

/** The Phil notice channel names, as the task row stores them. */
export const CHANNEL_LABEL: Readonly<Record<PhilV3BackgroundTaskChannel, string>> = {
  inbox: 'Inbox',
  imessage: 'iMessage',
  sms: 'Text',
  email: 'Email',
};

type PhoneChannel = Extract<PhilV3BackgroundTaskChannel, 'imessage' | 'sms'>;

/**
 * The phone channel a Text choice goes to: iMessage where the prefs row has it on (the Edge
 * reads `imessage_enabled`; the browser prefs read may not carry it yet), otherwise SMS, or none.
 */
export function textChannelFor(prefs: PhilNotifyPrefs | null): PhoneChannel | null {
  if (!prefs) return null;
  if ((prefs as PhilNotifyPrefs & { imessageEnabled?: boolean }).imessageEnabled === true) {
    return 'imessage';
  }
  return prefs.smsEnabled ? 'sms' : null;
}

/**
 * Which optional channels the person has turned on in `phil_notify_prefs`. An unread or failed
 * prefs read offers neither: the card never offers a channel that might not deliver.
 */
export function offeredChannels(prefs: PhilNotifyPrefs | null): OptionalChannel[] {
  if (!prefs) return [];
  return OPTIONAL_CHANNELS.filter((c) =>
    c === 'text' ? textChannelFor(prefs) !== null : prefs.emailEnabled,
  );
}

/** Phil's suggested channels, kept only where they are on. Inbox is implied, never chosen. */
export function initialChoice(
  suggested: readonly PhilV3BackgroundTaskChannel[] | undefined,
  offered: readonly OptionalChannel[],
): OptionalChannel[] {
  const wanted = suggested ?? [];
  const asks = (c: OptionalChannel) =>
    c === 'text' ? wanted.includes('imessage') || wanted.includes('sms') : wanted.includes(c);
  return offered.filter(asks);
}

/** The person's picks as the channel names the Start call and the task row use. */
export function contractChannels(
  choice: readonly OptionalChannel[],
  prefs: PhilNotifyPrefs | null,
): PhilV3BackgroundTaskChannel[] {
  const out: PhilV3BackgroundTaskChannel[] = [];
  for (const c of choice) {
    const channel = c === 'text' ? textChannelFor(prefs) : 'email';
    if (channel && !out.includes(channel)) out.push(channel);
  }
  return out;
}

/** Stable key for one proposal, so a double click or a reload after Start is one task. */
export function proposalKey(block: PhilV3BackgroundTaskBlock): string {
  const source = [
    block.title,
    block.taskKind,
    block.instructions ?? '',
    ...(block.steps ?? []),
  ].join('\u0001');
  let hash = 5381;
  for (let i = 0; i < source.length; i += 1) {
    hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
  }
  // agent-task-start takes 8 to 128 chars of [A-Za-z0-9_.:+/=-]; the padding keeps it 10 or more.
  return `bt-${(hash >>> 0).toString(36).padStart(7, '0')}-${source.length.toString(36)}`;
}

export function stepLabels(block: PhilV3BackgroundTaskBlock): string[] {
  return (block.steps ?? []).map((s) => s.trim()).filter((label) => label.length > 0);
}

export type StepState = 'done' | 'active' | 'queued' | 'stopped';

export interface StepRow {
  label: string;
  state: StepState;
  /** A clock time only where the record holds one; never invented per step. */
  time: string | null;
}

/** h:mm a in the viewer's locale, or '' for an unreadable value. */
export function clockTime(iso: string | null): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/**
 * The plan's steps against the task's progress. The row counts steps, not which step ran when,
 * so the only times shown are the ones the row holds: the active step has been working since
 * the last progress write (`updatedAt`), and the last step finished at `finishedAt`.
 */
export function stepRows(labels: readonly string[], task: PhilAgentTask): StepRow[] {
  const total = Math.max(labels.length, task.stepsTotal);
  const done = Math.min(task.stepsDone, total);
  const finished = task.status === 'done';
  const halted = task.status === 'failed' || task.status === 'stopped';
  const rows: StepRow[] = [];
  for (let i = 0; i < total; i += 1) {
    const label = labels[i] ?? `Step ${i + 1}`;
    if (finished || i < done) {
      const last = i === total - 1 && finished;
      rows.push({ label, state: 'done', time: last ? clockTime(task.finishedAt) : null });
    } else if (i === done && !halted && task.status === 'running') {
      rows.push({ label, state: 'active', time: clockTime(task.updatedAt) });
    } else {
      rows.push({ label, state: halted && i === done ? 'stopped' : 'queued', time: null });
    }
  }
  return rows;
}

export function percentDone(task: PhilAgentTask, labelCount: number): number {
  if (task.status === 'done') return 100;
  const total = Math.max(labelCount, task.stepsTotal);
  if (total <= 0) return 0;
  return Math.round((Math.min(task.stepsDone, total) / total) * 100);
}

/**
 * Time left, said plainly. The worker's `eta_seconds` wins; otherwise the plan's estimate minus
 * the time since start. Past the estimate it says so instead of counting below zero.
 */
export function timeLeftLabel(
  task: PhilAgentTask,
  estimatedMinutes: number | null,
  now: Date,
): string {
  if (task.status === 'queued') return 'Waiting to start';
  if (task.status !== 'running') return '';
  let seconds: number | null = null;
  if (typeof task.etaSeconds === 'number' && task.etaSeconds >= 0) {
    const from = new Date(task.updatedAt).getTime();
    const elapsed = Number.isNaN(from) ? 0 : Math.max(0, (now.getTime() - from) / 1000);
    seconds = task.etaSeconds - elapsed;
  } else if (estimatedMinutes && task.startedAt) {
    const started = new Date(task.startedAt).getTime();
    if (!Number.isNaN(started)) {
      seconds = estimatedMinutes * 60 - (now.getTime() - started) / 1000;
    }
  }
  if (seconds === null) return '';
  if (seconds <= 30) return 'Finishing up';
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? 'About 1 min left' : `About ${minutes} min left`;
}

export const STATUS_LABEL: Readonly<Record<PhilAgentTask['status'], string>> = {
  queued: 'Queued',
  running: 'Running',
  done: 'Done',
  failed: 'Did not finish',
  stopped: 'Stopped',
};

/** One line for the tray row under the task title. */
export function trayStatusLine(task: PhilAgentTask, now: Date): string {
  if (task.status === 'running' && task.stopRequestedAt) return 'Stopping after this step';
  if (task.status === 'running' || task.status === 'queued') {
    const steps = task.stepsTotal > 0 ? `${task.stepsDone} of ${task.stepsTotal} steps` : '';
    const left = timeLeftLabel(task, null, now);
    return [steps, left].filter(Boolean).join(' · ') || STATUS_LABEL[task.status];
  }
  if (task.status === 'done') {
    const review =
      task.needsReviewCount > 0
        ? `${task.needsReviewCount} ${task.needsReviewCount === 1 ? 'change needs' : 'changes need'} you`
        : 'Done';
    const at = clockTime(task.finishedAt);
    return at ? `${review} · ${at}` : review;
  }
  return STATUS_LABEL[task.status];
}
