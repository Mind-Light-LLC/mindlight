import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { FaChevronLeft, FaChevronRight, FaRocket, FaTimes } from 'react-icons/fa';
import {
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { IconMap } from '../constants';
import CapabilityMedia from './CapabilityMedia';
import StatusBadge from './StatusBadge';
import styles from './gallery.module.css';
import type { GuideCapability } from './types';

/**
 * The walkthrough for one use case: the footage, the screen it happens on, and
 * the steps.
 *
 * Prev/next walk the FILTERED list, so a reader who picked Grants stays inside
 * Grants. That is the whole reason the dialog knows its neighbours: reading four
 * grant use cases used to mean four round trips out to the grid.
 *
 * On the Modal contract since 2026-09-02 (D1.1c). The gallery it replaced
 * trapped nothing, restored nothing, and left the page scrollable behind the
 * scrim; this file then carried its own trap, restore, scroll lock and Escape.
 * Those four now come from the shared contract, so Escape closes the topmost
 * overlay only and the scroll lock survives out-of-order teardown. Arrow keys
 * stay local, since paging is this dialog's own idea. It keeps the guide's own
 * scrim z-index rather than the workspace rung: the guide is a marketing page
 * whose scrim has to clear the site navbar (`zIndex.navbar`), which outranks
 * every workspace overlay.
 */

interface CapabilityModalProps {
  capability: GuideCapability;
  tabLabel: string;
  accent: string;
  /** Position within the filtered list, 1-based, for the footer. */
  position: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export default function CapabilityModal({
  capability,
  tabLabel,
  accent,
  position,
  total,
  onClose,
  onPrev,
  onNext,
}: CapabilityModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const Icon = IconMap[capability.icon as keyof typeof IconMap] || FaRocket;

  const depth = useModalDepth();
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, onClose, true);
  useFocusTrap(true, dialogRef);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' && position > 1) onPrev();
      else if (event.key === 'ArrowRight' && position < total) onNext();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onPrev, onNext, position, total]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className={styles.scrim}
      style={{ '--gc-accent': accent } as React.CSSProperties}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={capability.title}
        tabIndex={-1}
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ duration: 0.25 }}
        onClick={(event) => event.stopPropagation()}
        className={styles.dialog}
      >
        <div style={{ position: 'relative' }}>
          <CapabilityMedia
            media={capability.media}
            window={capability.window}
            variant="dialog"
            caption={`${tabLabel} · ${capability.window}`}
          />
          <button type="button" className={styles.dialogClose} onClick={onClose} aria-label="Close">
            <FaTimes size={15} />
          </button>
        </div>

        <div className={styles.dialogBody}>
          <div className={styles.dialogTitleRow}>
            <span style={{ color: accent, display: 'inline-flex' }}>
              <Icon size={22} aria-hidden="true" />
            </span>
            <h3 className={styles.dialogTitle}>{capability.title}</h3>
            <StatusBadge status={capability.status} />
          </div>

          <p className={styles.dialogDetail}>{capability.detail}</p>

          <div className={styles.dialogSubhead}>How to use it</div>
          <ol className={styles.steps}>
            {capability.how.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          {total > 1 && (
            <div className={styles.dialogFoot}>
              <button
                type="button"
                className={styles.stepper}
                onClick={onPrev}
                disabled={position <= 1}
              >
                <FaChevronLeft size={10} aria-hidden="true" />
                Previous
              </button>
              <span className={styles.stepperPosition}>
                {position} of {total}
              </span>
              <button
                type="button"
                className={styles.stepper}
                onClick={onNext}
                disabled={position >= total}
              >
                Next
                <FaChevronRight size={10} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
