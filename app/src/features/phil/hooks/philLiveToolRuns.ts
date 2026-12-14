/**
 * Pure grouping helper: fold a flat `PhilLiveToolStep[]` into named "skill runs".
 *
 * Today Phil's tool activity renders as an ungrouped list of individual steps.
 * A multi-step skill run reads better as one named header ("ran donor
 * segmentation - 3 steps") the reader can expand. Neither the live frame nor the
 * retained `PhilLiveToolStep` carries a run id or skill name (see
 * `philLiveToolSteps.ts` + `philNdjsonFrames.ts`), so this helper derives the
 * grouping from what the step DOES carry: `toolClass` and `toolName`.
 *
 * Grouping rule (contiguous, order-preserving):
 *  - A `toolClass === 'skill'` step OPENS a run. Every following step folds into
 *    that run until the next skill step (or the end), so the skill and the reads
 *    it drove read as one unit.
 *  - Outside a skill run, maximal contiguous spans that share the same `toolName`
 *    fold together (a repeated read collapses to one row group).
 *
 * The result is strictly additive: callers fall back to the flat rendering when
 * there is 0 or 1 run, so tool-free and single-run turns are byte-unchanged.
 *
 * Pure + side-effect free. No `any`: the input is the existing typed step model,
 * reused (not forked).
 */

import type { PhilLiveToolStep } from './philLiveToolSteps';

/** Aggregate outcome of a run: running if anything is still running, else the worst outcome. */
export type PhilToolRunStatus = 'running' | 'done' | 'error';

/** A named group of contiguous tool steps rendered under one expandable header. */
export interface PhilToolRun {
  /** Stable id derived from the run's first step (stable across re-renders). */
  id: string;
  /** Humanized display name for the run header (e.g. `donor segmentation`). */
  name: string;
  /** The member steps, in arrival order. */
  steps: PhilLiveToolStep[];
  /** Aggregate status across the member steps. */
  status: PhilToolRunStatus;
  /** Number of member steps (convenience for the "- N steps" header copy). */
  stepCount: number;
  /** Summed latency of member steps that reported one (undefined when none did). */
  durationMs?: number;
  /**
   * True when this run was opened by a `toolClass === 'skill'` step. A named
   * skill run is always worth a header; a plain same-tool span may fall back to
   * flat rendering when it is the only run.
   */
  skillAnchored: boolean;
}

/** Humanize a raw tool name into a run header label (`donor_segmentation` -> `donor segmentation`). */
function humanizeRunName(toolName: string): string {
  const cleaned = toolName.trim();
  if (!cleaned) return 'working';
  return cleaned.replace(/[_-]+/g, ' ').toLowerCase();
}

/** Aggregate the outcome of a set of steps: running > error > done. */
function aggregateStatus(steps: PhilLiveToolStep[]): PhilToolRunStatus {
  if (steps.some((s) => s.status === 'running')) return 'running';
  if (steps.some((s) => s.ok === false)) return 'error';
  return 'done';
}

/** Sum the reported latencies of a set of steps (undefined when none reported one). */
function aggregateDurationMs(steps: PhilLiveToolStep[]): number | undefined {
  let total = 0;
  let seen = false;
  for (const step of steps) {
    if (typeof step.durationMs === 'number' && Number.isFinite(step.durationMs)) {
      total += step.durationMs;
      seen = true;
    }
  }
  return seen ? total : undefined;
}

/** A run under construction while walking the step list. */
interface RunAccumulator {
  anchorStep: PhilLiveToolStep;
  steps: PhilLiveToolStep[];
  skillAnchored: boolean;
  /** The tool name a plain (non-skill) span groups by. */
  groupToolName: string;
}

/** Finalize an in-progress accumulator into an immutable `PhilToolRun`. */
function sealRun(acc: RunAccumulator): PhilToolRun {
  const name = acc.skillAnchored
    ? humanizeRunName(acc.anchorStep.toolName)
    : humanizeRunName(acc.groupToolName);
  const durationMs = aggregateDurationMs(acc.steps);
  return {
    id: `run-${acc.anchorStep.toolInvocationId}`,
    name,
    steps: acc.steps,
    status: aggregateStatus(acc.steps),
    stepCount: acc.steps.length,
    ...(durationMs != null ? { durationMs } : {}),
    skillAnchored: acc.skillAnchored,
  };
}

/** Start a fresh accumulator seeded by a step (a skill step or a new tool span). */
function openRun(step: PhilLiveToolStep): RunAccumulator {
  return {
    anchorStep: step,
    steps: [step],
    skillAnchored: step.toolClass === 'skill',
    groupToolName: step.toolName,
  };
}

/**
 * Group a flat, ordered `PhilLiveToolStep[]` into contiguous named runs.
 *
 * A skill step opens a run that absorbs the following non-skill steps; outside a
 * skill run, contiguous same-tool-name steps fold together. Order is preserved
 * and every input step appears in exactly one run. Empty input yields `[]`.
 */
export function groupPhilLiveToolRuns(steps: PhilLiveToolStep[]): PhilToolRun[] {
  if (!Array.isArray(steps) || steps.length === 0) return [];

  const runs: PhilToolRun[] = [];
  let current: RunAccumulator | null = null;

  for (const step of steps) {
    const isSkill = step.toolClass === 'skill';

    if (current === null) {
      current = openRun(step);
      continue;
    }

    if (isSkill) {
      // A new skill step always opens a new run.
      runs.push(sealRun(current));
      current = openRun(step);
      continue;
    }

    if (current.skillAnchored) {
      // Absorb the step under the open skill run.
      current.steps.push(step);
      continue;
    }

    if (current.groupToolName === step.toolName) {
      // Extend the current same-tool span.
      current.steps.push(step);
      continue;
    }

    // A different tool name in a non-skill span starts a new run.
    runs.push(sealRun(current));
    current = openRun(step);
  }

  if (current !== null) runs.push(sealRun(current));
  return runs;
}
