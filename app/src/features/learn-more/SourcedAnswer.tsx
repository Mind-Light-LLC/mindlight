import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { FileText, Sparkles } from 'lucide-react';
import styles from './learnMore.module.css';

/** An example answer whose figure carries a citation chip back to its record. */
export function SourcedAnswer(): JSX.Element {
  const reduced = useReducedMotion() ?? false;
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.answer}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Sparkles size={15} aria-hidden className={styles.accent} />
        <span className={styles.muted}>How much is left on the youth program grant?</span>
        <span className={styles.tag} style={{ marginLeft: 'auto' }}>
          Example
        </span>
      </div>
      <p className={styles.answerText}>
        $46,200 of the $120,000 award is unspent, with the report due in 30 days.{' '}
        <button
          type="button"
          className={styles.cite}
          aria-expanded={open}
          aria-controls="learn-more-source-record"
          onClick={() => setOpen((v) => !v)}
        >
          <FileText size={13} aria-hidden />
          Grant record
        </button>
      </p>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id="learn-more-source-record"
            className={styles.record}
            initial={reduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
          >
            <strong>Youth program grant, example record</strong>
            <span className={styles.muted}>Award $120,000 · Spent to date $73,800</span>
            <span className={styles.muted}>Report due in 30 days</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
