import type { PhilBackgroundTaskBlock, PhilBackgroundTaskChannel } from '@/types/philEnvelope';

/**
 * Render-edge bound for a `background_task` block (the Start card). Same posture as the rest of
 * `boundBlocksClient`: trust nothing from the wire, clamp what is long, drop what is unusable.
 *
 * The caps follow the `phil_agent_tasks` CHECK constraints the Start call has to satisfy
 * (title 1..140, kind `^[a-z][a-z0-9_]{0,39}$`, instructions up to 8000, at most 40 actions,
 * steps_total up to 50) and the tool schema's 2 to 12 planned steps. A card the table would
 * refuse is dropped here rather than offering a Start that cannot succeed.
 */
export const BACKGROUND_TASK_CAPS_CLIENT = {
  titleMax: 140,
  stepsMax: 12,
  stepLabelMax: 160,
  instructionsMax: 8000,
  allowedActionsMax: 40,
  allowedActionMax: 80,
  estimatedMinutesMax: 1440,
  taskIdMax: 64,
} as const;

const TASK_KIND = /^[a-z][a-z0-9_]{0,39}$/;
const CHANNELS: readonly PhilBackgroundTaskChannel[] = ['inbox', 'imessage', 'sms', 'email'];

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function boundBackgroundTaskBlockClient(
  block: PhilBackgroundTaskBlock,
  maxCitations: number,
): PhilBackgroundTaskBlock | null {
  const caps = BACKGROUND_TASK_CAPS_CLIENT;
  const title = text(block.title, caps.titleMax);
  const taskKind = typeof block.taskKind === 'string' ? block.taskKind.trim() : '';
  if (!title || !TASK_KIND.test(taskKind)) return null;

  const rawSteps: unknown[] = Array.isArray(block.steps) ? block.steps : [];
  const steps = rawSteps
    .map((step) => text(step, caps.stepLabelMax))
    .filter((label) => label.length > 0)
    .slice(0, caps.stepsMax);
  if (steps.length === 0) return null;

  const minutes = Number(block.estimatedMinutes);
  const estimatedMinutes =
    Number.isFinite(minutes) && minutes >= 1
      ? Math.min(Math.round(minutes), caps.estimatedMinutesMax)
      : 0;

  const rawChannels: unknown[] = Array.isArray(block.notifyChannels) ? block.notifyChannels : [];
  const notifyChannels = CHANNELS.filter((c) => rawChannels.includes(c));

  const out: PhilBackgroundTaskBlock = {
    kind: 'background_task',
    title,
    taskKind,
    steps,
    estimatedMinutes,
    notifyChannels: notifyChannels.includes('inbox')
      ? notifyChannels
      : ['inbox', ...notifyChannels],
  };
  const instructions = text(block.instructions, caps.instructionsMax);
  if (instructions) out.instructions = instructions;
  if (Array.isArray(block.allowedActions)) {
    out.allowedActions = block.allowedActions
      .map((action) => text(action, caps.allowedActionMax))
      .filter((action) => action.length > 0)
      .slice(0, caps.allowedActionsMax);
  }
  const taskId = text(block.taskId, caps.taskIdMax);
  if (taskId) out.taskId = taskId;
  if (Array.isArray(block.citations)) out.citations = block.citations.slice(0, maxCitations);
  return out;
}
