import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { philLiveToolStepText } from '../../hooks/philLiveToolStepLabels';
import { ToolClassIcon } from './philLiveToolClassMeta';
import { PhilLiveToolStepDetail } from './PhilLiveToolStepDetail';
import { PhilStepProgressNote } from './PhilStepProgressNote';
import { formatStepSeconds, PHIL_STEP_DOT } from './philStepsFoldSummary';
import styles from './philStepRows.module.css';

/**
 * One Phil 3.5 step row: a 26px icon plate, the plain-language label, a trailing
 * detail with the surface and the measured time, then a neutral check when done,
 * a danger cross when it failed, or the gold spinner while it runs. Tapping the
 * row toggles the existing `PhilLiveToolStepDetail` underneath it, and the
 * optional progress note (the future `model_update` line) sits under the row.
 *
 * Expand state is LOCAL per-row UI state and is never persisted onto the
 * authoritative message. The row's words carry its meaning, so the class is
 * conveyed by icon plus text (the detail names it), never colour alone. Rows are
 * laid out by the group that mounts them (`PhilStepRowList`), which draws the
 * hairline separators. No `any`.
 */

export interface PhilLiveToolRowProps {
  step: PhilLiveToolStep;
}

/**
 * The chat's one in-progress mark (step rows and the activity strip). A CSS ring
 * from the step stylesheet, which pulses instead of spinning under
 * `prefers-reduced-motion`.
 */
export function PhilLiveSpinner({ testId, label }: { testId?: string; label?: string }) {
  return (
    <span
      className={styles.spinner}
      data-testid={testId}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

function StatusMark({ step }: { step: PhilLiveToolStep }) {
  if (step.status !== 'done') return <PhilLiveSpinner label="In progress" />;
  if (step.ok === false) {
    return (
      <X size={16} strokeWidth={2.4} className={styles.failed} role="img" aria-label="Failed" />
    );
  }
  return (
    <Check size={16} strokeWidth={2.4} className={styles.check} role="img" aria-label="Done" />
  );
}

/** "Donors · 0.6s": the surface the read consulted, then the time once the step is done. */
function RowDetail({ step }: { step: PhilLiveToolStep }) {
  const duration = step.status === 'done' ? formatStepSeconds(step.durationMs) : null;
  if (!step.surface && !duration) return null;
  return (
    <span className={styles.detail}>
      {step.surface ? (
        /**
         * The dashboard tab this read consulted. Provenance the Edge has sent on
         * every recognized read tool since Slice D, so a person can see Phil
         * went to Donors and Finance rather than trusting that it did. Absent
         * for any tool outside the closed map, so it is never a guess.
         */
        <span data-testid="phil-live-tool-surface">{step.surface}</span>
      ) : null}
      {step.surface && duration ? PHIL_STEP_DOT : null}
      {duration ? <span data-testid="phil-live-tool-duration">{duration}</span> : null}
    </span>
  );
}

export function PhilLiveToolRow({ step }: PhilLiveToolRowProps) {
  const [expanded, setExpanded] = useState(false);
  const failed = step.status === 'done' && step.ok === false;

  return (
    <div
      className={styles.item}
      data-testid="phil-live-tool-row"
      data-status={failed ? 'failed' : step.status}
    >
      <button
        type="button"
        className={styles.row}
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
        data-testid="phil-live-tool-row-toggle"
      >
        <span className={styles.plate} aria-hidden>
          <ToolClassIcon toolClass={step.toolClass} toolName={step.toolName} size={14} />
        </span>
        <span className={styles.label}>{philLiveToolStepText(step)}</span>
        <RowDetail step={step} />
        <span className={styles.status}>
          <StatusMark step={step} />
        </span>
      </button>
      <PhilStepProgressNote note={step.progressNote} />
      {expanded ? (
        <div className={`${styles.detailPanel} ${styles.item}`}>
          <PhilLiveToolStepDetail step={step} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The rows as one inset group with hairline separators inset from the text.
 * `live` makes it a polite log, so a screen reader hears each new step once.
 */
export function PhilStepRowList({
  steps,
  label,
  live = false,
  testId,
}: {
  steps: PhilLiveToolStep[];
  label: string;
  live?: boolean;
  testId?: string;
}) {
  return (
    <div
      className={styles.group}
      role={live ? 'log' : 'group'}
      aria-live={live ? 'polite' : undefined}
      aria-label={label}
      data-testid={testId}
    >
      {steps.map((step, index) => (
        <React.Fragment key={step.toolInvocationId}>
          {index > 0 ? <div className={styles.separator} aria-hidden /> : null}
          <PhilLiveToolRow step={step} />
        </React.Fragment>
      ))}
    </div>
  );
}
