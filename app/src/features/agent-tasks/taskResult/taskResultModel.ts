import type { PhilAgentTask, PhilAgentTaskStatus } from '@api';
import type { PhilAgentTaskDetail } from '@api/domains/agentTasksDetail';
import type { AgentTaskRecord } from '../types';

/**
 * Pure copy and grouping for the task result view (cell C5). Nothing here reads or writes;
 * the view and its tests share it so the words a person sees are pinned in one place.
 */

export type TaskChipTone = 'success' | 'info' | 'neutral' | 'warning' | 'danger';

const CHIP: Record<PhilAgentTaskStatus, { label: string; tone: TaskChipTone }> = {
  done: { label: 'Done', tone: 'success' },
  running: { label: 'Running', tone: 'info' },
  queued: { label: 'Waiting to start', tone: 'neutral' },
  stopped: { label: 'Stopped', tone: 'warning' },
  failed: { label: 'Did not finish', tone: 'danger' },
};

export function taskStatusChip(status: PhilAgentTaskStatus): { label: string; tone: TaskChipTone } {
  return CHIP[status];
}

function ms(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

/** `9:42 AM` in the viewer's own time zone. */
export function clockLabel(iso: string | null): string | null {
  const t = ms(iso);
  if (t === null) return null;
  return new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** `5 min`, `1 h 5 min`, or `under a minute`. */
export function durationLabel(fromIso: string | null, toIso: string | null): string | null {
  const from = ms(fromIso);
  const to = ms(toIso);
  if (from === null || to === null || to < from) return null;
  const minutes = Math.floor((to - from) / 60_000);
  if (minutes < 1) return 'under a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** The header's second line: who ran it and when, in the order a person reads a receipt. */
export function taskMetaLine(task: PhilAgentTask, now: Date = new Date()): string {
  const parts = ['Phil'];
  const started = clockLabel(task.startedAt);
  if (task.status === 'queued' || !started) {
    parts.push(`asked ${clockLabel(task.createdAt) ?? 'just now'}`);
    return parts.join(' · ');
  }
  parts.push(`started ${started}`);
  if (task.status === 'running') {
    const ran = durationLabel(task.startedAt, now.toISOString());
    if (ran) parts.push(`running for ${ran}`);
    return parts.join(' · ');
  }
  const finished = clockLabel(task.finishedAt);
  if (finished) parts.push(`${task.status === 'done' ? 'finished' : 'ended'} ${finished}`);
  const ran = durationLabel(task.startedAt, task.finishedAt);
  if (ran) parts.push(`ran ${ran}`);
  return parts.join(' · ');
}

/** `3 of 6 steps done`; null when the task has no plan yet. */
export function progressLine(task: PhilAgentTask): string | null {
  if (task.stepsTotal <= 0) return null;
  return `${Math.min(task.stepsDone, task.stepsTotal)} of ${task.stepsTotal} steps done`;
}

const END_REASON: Record<string, string> = {
  stopped: 'You asked Phil to stop, so it stopped after the step in flight.',
  flag_off: 'Background tasks were turned off for this workspace, so the task stopped.',
};

/** One plain sentence for why a task ended early, or null. */
export function endReasonLine(detail: PhilAgentTaskDetail): string | null {
  if (detail.status === 'done' || detail.status === 'running' || detail.status === 'queued')
    return null;
  if (detail.endReason && END_REASON[detail.endReason]) return END_REASON[detail.endReason];
  return detail.status === 'failed'
    ? 'Phil could not finish this task. What it found before it stopped is below.'
    : 'This task stopped before it finished.';
}

export interface TaskResultGroups {
  /** Waiting on a person: approve or reject. */
  needsYou: AgentTaskRecord[];
  /** Approved and run, or running now: what the task created. */
  created: AgentTaskRecord[];
  /** Declined, cancelled or failed when run. */
  closed: AgentTaskRecord[];
}

export function groupTaskWorkItems(records: readonly AgentTaskRecord[]): TaskResultGroups {
  const groups: TaskResultGroups = { needsYou: [], created: [], closed: [] };
  for (const r of records) {
    if (r.source !== 'work_item') continue;
    if (r.status === 'needs_approval') groups.needsYou.push(r);
    else if (r.status === 'running' || r.resolution === 'executed' || r.resolution === 'completed')
      groups.created.push(r);
    else groups.closed.push(r);
  }
  return groups;
}

/** At most three chips, each a question that sends from the result into Phil. */
export function followUpChips(task: PhilAgentTask, needsYouCount: number): string[] {
  const chips: string[] = [];
  if (needsYouCount > 0) chips.push('Walk me through what needs me');
  if (task.status === 'done') chips.push('Summarize what changed');
  if (task.status === 'failed' || task.status === 'stopped')
    chips.push('Pick up where this task left off');
  if (task.status === 'running' || task.status === 'queued') chips.push('What is it doing now?');
  chips.push('What should I do next?');
  return chips.slice(0, 3);
}

/** The prompt Phil receives from the result view: the question, then which task it is about. */
export function askPhilPrompt(task: PhilAgentTask, question: string): string {
  const q = question.trim();
  const state = taskStatusChip(task.status).label.toLowerCase();
  return `${q}\n\nThis is about my background task "${task.title}" (task ${task.id}, ${state}).`;
}
