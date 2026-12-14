import { ArrowRight, CalendarDays, RefreshCw } from 'lucide-react';
import { typography } from '@styles/tokens';
import type { NextDecisionState, PageDecision } from './pageTypes';
import styles from './workspacePages.module.css';

interface NextDecisionCardProps {
  accent: string;
  state: NextDecisionState;
}

function DecisionContent({ decision }: { decision: PageDecision }) {
  return (
    <>
      <h2 className={styles.decisionTitle} style={{ fontFamily: typography.serif }}>
        {decision.title}
      </h2>
      <p className={styles.decisionDetail}>{decision.detail}</p>
    </>
  );
}

export function NextDecisionCard({ accent, state }: NextDecisionCardProps) {
  const isReady = state.status === 'ready' || state.status === 'stale';
  return (
    <section
      aria-label="Next decision"
      className={styles.decision}
      style={{ borderLeftColor: accent }}
      aria-busy={state.status === 'loading'}
    >
      <div className={styles.decisionIcon} style={{ color: accent }} aria-hidden="true">
        <CalendarDays size={21} />
      </div>
      <div className={styles.decisionCopy}>
        <span className={styles.eyebrow}>Next decision</span>
        {isReady ? (
          <DecisionContent decision={state.decision} />
        ) : state.status === 'loading' ? (
          <p role="status" className={styles.decisionDetail}>
            Checking for a decision…
          </p>
        ) : state.status === 'error' ? (
          <>
            <h2 className={styles.decisionTitle} style={{ fontFamily: typography.serif }}>
              Could not load the next decision
            </h2>
            <p className={styles.decisionDetail}>
              This page may still have work that needs review.
            </p>
          </>
        ) : (
          <>
            <h2 className={styles.decisionTitle} style={{ fontFamily: typography.serif }}>
              No decision queued
            </h2>
            <p className={styles.decisionDetail}>This page has no pending decision right now.</p>
          </>
        )}
      </div>
      <div className={styles.decisionActions}>
        {isReady ? (
          <>
            {state.decision.dueLabel ? (
              <span className={styles.dueLabel}>{state.decision.dueLabel}</span>
            ) : null}
            {state.status === 'stale' ? (
              <span className={styles.staleLabel}>May be out of date</span>
            ) : null}
            <button type="button" className={styles.decisionButton} onClick={state.decision.onOpen}>
              {state.decision.actionLabel} <ArrowRight size={16} aria-hidden="true" />
            </button>
            {state.status === 'stale' ? (
              <button type="button" className={styles.textButton} onClick={state.refresh}>
                <RefreshCw size={15} aria-hidden="true" /> Refresh
              </button>
            ) : null}
          </>
        ) : state.status === 'error' ? (
          <button type="button" className={styles.decisionButton} onClick={state.retry}>
            Try again
          </button>
        ) : null}
      </div>
    </section>
  );
}
