import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { PhilToolRun } from '../../hooks/philLiveToolRuns';
import { PhilStepRowList } from './PhilLiveToolRow';
import { formatStepSeconds, PHIL_STEP_DOT } from './philStepsFoldSummary';
import styles from './philStepRows.module.css';

/**
 * One named skill run inside "What Phil did" ("Grant Finder · 3 steps · 2.4s"),
 * which opens to the run's member steps as the same grouped rows the live turn
 * showed. Only mounted when a turn spans two or more runs. Presentational: expand
 * state is LOCAL UI state, never persisted. No `any`.
 */

interface PhilToolRunSectionProps {
  run: PhilToolRun;
  /** When true the section starts expanded. */
  defaultOpen?: boolean;
}

function runSummary(run: PhilToolRun): string {
  const parts = [run.name, `${run.stepCount} step${run.stepCount === 1 ? '' : 's'}`];
  if (run.status === 'running') parts.push('Still working');
  else if (run.status === 'error') parts.push("Couldn't finish");
  const duration = formatStepSeconds(run.durationMs);
  if (duration) parts.push(duration);
  return parts.join(PHIL_STEP_DOT);
}

export function PhilToolRunSection({ run, defaultOpen = false }: PhilToolRunSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: '0.35rem' }}>
      <button
        type="button"
        className={styles.fold}
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        data-testid="phil-tool-run-toggle"
        data-status={run.status}
        style={{ alignSelf: 'flex-start' }}
      >
        {runSummary(run)}
        <ChevronRight size={13} strokeWidth={2.4} className={styles.foldChevron} aria-hidden />
      </button>
      {open ? (
        <div className={styles.item} data-testid="phil-tool-run-steps">
          <PhilStepRowList steps={run.steps} label={run.name} />
        </div>
      ) : null}
    </div>
  );
}
