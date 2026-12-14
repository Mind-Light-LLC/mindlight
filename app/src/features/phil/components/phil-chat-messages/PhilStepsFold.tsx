import React, { useId, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { groupPhilLiveToolRuns } from '../../hooks/philLiveToolRuns';
import { PhilStepRowList } from './PhilLiveToolRow';
import { PhilToolRunSection } from './PhilToolRunSection';
import { philStepsFoldLabel } from './philStepsFoldSummary';
import styles from './philStepRows.module.css';

/**
 * A finished turn's steps folded into one pill (Phil 3.5 frames F7a and F7b):
 * "Phil worked through 4 steps · 5.3s". Opening it shows "What Phil did", the
 * same rows the turn streamed, then anything else the turn retained (its phase
 * trail and receipt, passed as children), then a footer built only from facts
 * the envelope carried ("4 sources · Nothing changed in your records").
 *
 * When the turn spans two or more named skill runs, each run keeps its own
 * collapsible section, so a long turn still reads as units. Expand state is
 * local UI state. Under reduced motion the panel fades in and does not move.
 */

interface PhilStepsFoldProps {
  steps: PhilLiveToolStep[];
  footer?: string | null;
  children?: React.ReactNode;
  /** Start open. The answer anatomy's Details fold is already a disclosure. */
  defaultOpen?: boolean;
}

const PANEL_CAPTION = 'What Phil did';

export function PhilStepsFold({
  steps,
  footer = null,
  children,
  defaultOpen = false,
}: PhilStepsFoldProps) {
  const [open, setOpen] = useState(defaultOpen);
  const reduceMotion = useReducedMotion();
  const panelId = useId();
  const runs = groupPhilLiveToolRuns(steps);
  // Sections only for two or more named skill runs. Plain reads of different
  // tools also come back as separate runs, and those read as one flat list.
  const grouped = runs.filter((run) => run.skillAnchored).length >= 2;

  return (
    <div data-testid="phil-steps-fold" style={{ width: '100%', marginBottom: '0.35rem' }}>
      <button
        type="button"
        className={styles.fold}
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="phil-thinking-log-toggle"
        onClick={() => setOpen((current) => !current)}
      >
        {philStepsFoldLabel(steps)}
        <ChevronRight size={13} strokeWidth={2.4} className={styles.foldChevron} aria-hidden />
      </button>
      {open ? (
        <motion.div
          id={panelId}
          data-testid="phil-thinking-log"
          initial={{ opacity: 0, y: reduceMotion ? 0 : -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduceMotion ? { duration: 0.15 } : { type: 'spring', stiffness: 420, damping: 30 }
          }
          style={{ marginTop: '0.6rem' }}
        >
          <p className={styles.caption} aria-hidden>
            {PANEL_CAPTION}
          </p>
          {grouped ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {runs.map((run) => (
                <PhilToolRunSection key={run.id} run={run} />
              ))}
            </div>
          ) : (
            <PhilStepRowList steps={steps} label={PANEL_CAPTION} testId="phil-steps-fold-rows" />
          )}
          {children ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
                marginTop: '0.5rem',
              }}
            >
              {children}
            </div>
          ) : null}
          {footer ? (
            <p className={styles.footer} data-testid="phil-steps-fold-footer">
              {footer}
            </p>
          ) : null}
        </motion.div>
      ) : null}
    </div>
  );
}
