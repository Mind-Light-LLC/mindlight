import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';

import styles from './PhilDomainIntakeCard.module.css';

export type PhilIntakeQueuedBannerProps = {
  /** Registry accent hex — drives CSS --phil-intake-accent for border/surface mix. */
  accent: string;
  finishHint: string;
};

/**
 * Success state shown after intake is queued — keeps PhilDomainIntakeCard under modularity ceiling.
 */
export function PhilIntakeQueuedBanner({ accent, finishHint }: PhilIntakeQueuedBannerProps) {
  return (
    <motion.div
      style={{ ['--phil-intake-accent' as string]: accent } as React.CSSProperties}
      className={styles.queuedBanner}
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
    >
      <span className={styles.queuedBannerIcon}>
        <motion.span
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 22, delay: 0.08 }}
        >
          <CheckCircle2 size={18} strokeWidth={2.25} color={accent} aria-hidden />
        </motion.span>
      </span>
      <strong>Queued.</strong> {finishHint}
    </motion.div>
  );
}
