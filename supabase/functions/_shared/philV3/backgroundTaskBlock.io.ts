/**
 * The `background_task` block's validate-and-bound pass (Edge / Deno runtime). Background agent
 * tasks, cell C3. Called by `validateBlock` in `blocks.io.ts`, kept here so that module does not
 * grow and so the bounds sit next to the block they guard.
 *
 * A background task block is a proposal Phil drew with `propose_background_task`: rendering it
 * starts nothing. A block with no title, no task kind or no steps cannot be started, so it is
 * dropped; everything else is clamped. Pure: no I/O, no `any`, no em dashes.
 */

import { isPhilV3Citation } from './citation.ts';
import type { PhilV3BackgroundTaskBlock, PhilV3BackgroundTaskChannel } from './envelope.ts';

export const BACKGROUND_TASK_BLOCK_CAPS = {
  titleMax: 140,
  taskKindMax: 40,
  maxSteps: 12,
  stepLabelMax: 120,
  maxMinutes: 1440,
  instructionsMax: 8000,
  maxActions: 40,
  actionMax: 80,
  maxCitations: 8,
} as const;

const C = BACKGROUND_TASK_BLOCK_CAPS;
const CHANNELS: readonly PhilV3BackgroundTaskChannel[] = ['inbox', 'imessage', 'sms', 'email'];
const TASK_KIND = /^[a-z][a-z0-9_]{0,39}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clip = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

function stepsOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const step of raw) {
    const label = clip(step, C.stepLabelMax);
    if (label) out.push(label);
    if (out.length >= C.maxSteps) break;
  }
  return out;
}

function channelsOf(raw: unknown): PhilV3BackgroundTaskChannel[] {
  const picked: unknown[] = Array.isArray(raw) ? raw : [];
  return CHANNELS.filter((c) => c === 'inbox' || picked.includes(c));
}

function actionsOf(raw: unknown[]): string[] {
  const out: string[] = [];
  for (const a of raw) {
    const name = clip(a, C.actionMax);
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= C.maxActions) break;
  }
  return out;
}

/** The bounded block, or null to drop it. Never throws. */
export function validateBackgroundTaskBlock(
  block: PhilV3BackgroundTaskBlock,
): PhilV3BackgroundTaskBlock | null {
  const title = clip(block.title, C.titleMax);
  const taskKind = clip(block.taskKind, C.taskKindMax);
  const steps = stepsOf(block.steps);
  if (!title || !TASK_KIND.test(taskKind) || steps.length === 0) return null;
  const minutes =
    typeof block.estimatedMinutes === 'number' && Number.isFinite(block.estimatedMinutes)
      ? Math.min(Math.max(1, Math.round(block.estimatedMinutes)), C.maxMinutes)
      : 1;
  const out: PhilV3BackgroundTaskBlock = {
    kind: 'background_task',
    title,
    taskKind,
    steps,
    estimatedMinutes: minutes,
    notifyChannels: channelsOf(block.notifyChannels),
  };
  const instructions = clip(block.instructions, C.instructionsMax);
  if (instructions) out.instructions = instructions;
  if (Array.isArray(block.allowedActions)) out.allowedActions = actionsOf(block.allowedActions);
  if (typeof block.taskId === 'string' && UUID.test(block.taskId)) out.taskId = block.taskId;
  if (Array.isArray(block.citations)) {
    out.citations = block.citations.filter(isPhilV3Citation).slice(0, C.maxCitations);
  }
  return out;
}
