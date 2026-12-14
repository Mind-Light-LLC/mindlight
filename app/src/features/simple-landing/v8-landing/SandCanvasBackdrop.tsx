import React from 'react';
import styles from './sandCanvasBackdrop.module.css';

export interface SandCanvasBackdropProps {
  reducedMotion?: boolean;
}

/**
 * Calm, compositor-stable warm sand-toned paper backdrop for the Morning-light
 * homepage and Solutions surfaces (zero continuous repaints or blend-mode thrash).
 */
export function SandCanvasBackdrop(_props: SandCanvasBackdropProps): JSX.Element {
  return (
    <div className={styles.backdrop} aria-hidden="true" data-testid="sand-canvas-backdrop">
      <div className={styles.duneWaveA} />
      <div className={styles.duneWaveB} />
      <div className={styles.grain} />
    </div>
  );
}
