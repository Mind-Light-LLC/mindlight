import React from 'react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { PhilStepRowList } from './PhilLiveToolRow';
import styles from './philStepRows.module.css';

/**
 * What Phil is doing, shown WHILE a turn streams (Phil 3.5 frame F2). Driven by
 * the real `tool_start` / `tool_end` frames the deployed `phil` Edge emits
 * (relayed via `onProgressFrame`). The steps are one inset group of rows with
 * hairline separators, under a quiet "What Phil is doing" caption, instead of a
 * wrap of bordered pills. Each row is tappable for its detail. Renders nothing
 * when there are no steps, so a turn that calls no tools looks as it did before.
 *
 * The group is a polite log, so a screen reader announces each new step once
 * without interrupting. Presentational only: no state, no fetch.
 */

interface PhilLiveToolStepsProps {
  steps: PhilLiveToolStep[];
}

const CAPTION = 'What Phil is doing';

export function PhilLiveToolSteps({ steps }: PhilLiveToolStepsProps) {
  if (!Array.isArray(steps) || steps.length === 0) return null;

  return (
    <div
      data-testid="phil-live-tool-steps"
      style={{ marginTop: '0.4rem', marginBottom: '0.35rem' }}
    >
      <p className={styles.caption} aria-hidden>
        {CAPTION}
      </p>
      <PhilStepRowList steps={steps} label={CAPTION} live />
    </div>
  );
}
