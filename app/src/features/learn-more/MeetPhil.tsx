import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, LoaderCircle, Sparkles } from 'lucide-react';
import { PHIL_RUNS } from './learnMoreContent';
import styles from './learnMore.module.css';

const STEP_MS = 1100;
const HOLD_MS = 3600;

/**
 * A scripted Phil run: the ask, the tool steps going from running to done,
 * then the result waiting on an approve button. Cycles through three runs.
 * Under reduced motion it shows each run finished and does not auto-advance.
 */
export function MeetPhil(): JSX.Element {
  const reduced = useReducedMotion() ?? false;
  const [runIndex, setRunIndex] = useState(0);
  const [doneCount, setDoneCount] = useState(0);
  const run = PHIL_RUNS[runIndex] ?? PHIL_RUNS[0];
  const stepCount = run.steps.length;
  const finished = reduced || doneCount >= stepCount;

  useEffect(() => {
    if (reduced) return undefined;
    const delay = doneCount >= stepCount ? HOLD_MS : STEP_MS;
    const timer = setTimeout(() => {
      if (doneCount >= stepCount) {
        setDoneCount(0);
        setRunIndex((i) => (i + 1) % PHIL_RUNS.length);
      } else {
        setDoneCount((n) => n + 1);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [doneCount, stepCount, reduced]);

  const pick = (index: number) => {
    setRunIndex(index);
    setDoneCount(0);
  };

  return (
    <div className={styles.philCard} data-testid="learn-more-phil-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.9rem' }}>
        <Sparkles size={16} aria-hidden className={styles.accent} />
        <span className={styles.cardTitle}>Phil</span>
        <span className={styles.tag} style={{ marginLeft: 'auto' }}>
          Example
        </span>
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={run.id}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
        >
          <p className={styles.ask}>{run.ask}</p>
          <ul className={styles.steps} aria-label="Phil's steps">
            {run.steps.map((step, i) => {
              const done = reduced || i < doneCount;
              const running = !done && i === doneCount;
              return (
                <li key={step.label} className={`${styles.step} ${done ? styles.stepDone : ''}`}>
                  {done ? (
                    <Check size={15} aria-hidden />
                  ) : running ? (
                    <LoaderCircle size={15} aria-hidden className={styles.spin} />
                  ) : (
                    <span style={{ width: 15, display: 'inline-block' }} aria-hidden />
                  )}
                  <span>{step.label}</span>
                  <span className={styles.srOnly}>
                    {done ? ' (done)' : running ? ' (running)' : ''}
                  </span>
                </li>
              );
            })}
          </ul>
          {finished ? (
            <motion.div
              className={styles.result}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div>
                <div className={styles.cardTitle}>{run.resultTitle}</div>
                <div className={styles.muted}>{run.resultMeta}</div>
              </div>
              <span className={styles.primary} style={{ padding: '0.5rem 1rem', fontSize: 14 }}>
                {run.approveLabel}
              </span>
            </motion.div>
          ) : null}
        </motion.div>
      </AnimatePresence>
      <div className={styles.dots} role="group" aria-label="Choose an example run">
        {PHIL_RUNS.map((r, i) => (
          <button
            key={r.id}
            type="button"
            aria-label={`Show example ${i + 1}: ${r.resultTitle}`}
            aria-current={i === runIndex ? 'true' : undefined}
            className={`${styles.dot} ${i === runIndex ? styles.dotActive : ''}`}
            onClick={() => pick(i)}
          />
        ))}
      </div>
    </div>
  );
}
