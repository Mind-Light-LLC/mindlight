import { forwardRef } from 'react';
import { formatLatency, formatRecordsRead, type ActivityRow } from './philPageActivity';
import { formatWhen } from './philPageModel';
import styles from './philPage.module.css';

/**
 * How Phil actually responded to one turn: what was asked, his full reply, the
 * label and why, the door, time to reply and the records he read. Anything the
 * turn log does not hold reads "Not recorded", never zero (DR-006).
 */
export const PhilTurnPanel = forwardRef<HTMLElement, { row: ActivityRow | null; now: Date }>(
  function PhilTurnPanel({ row, now }, ref) {
    return (
      <aside
        ref={ref}
        tabIndex={-1}
        className={`${styles.card} ${styles.turnPanel}`}
        aria-labelledby="phil-page-turn"
        data-testid="phil-turn-panel"
      >
        <div className={styles.cardHead}>
          <h2 id="phil-page-turn">
            {row ? `Turn at ${formatWhen(row.createdAt, now)}` : 'Choose a turn'}
          </h2>
        </div>
        {!row ? (
          <p className={styles.note}>Select a turn to read what was asked and how Phil replied.</p>
        ) : (
          <>
            <div className={styles.said}>
              <span className={styles.saidLabel}>{row.who} asked</span>
              <p className={styles.bubbleAsk}>{row.question}</p>
            </div>
            <div className={styles.said}>
              <span className={styles.saidLabel}>Phil replied</span>
              <p className={styles.bubbleReply} data-testid="phil-turn-reply">
                {row.reply ?? 'No reply is recorded for this turn.'}
              </p>
            </div>
            <div className={styles.labelBox}>
              <span>
                <b>Labelled </b>
                <span className={styles.chip} data-tone={row.result.tone}>
                  {row.result.label}
                </span>
              </span>
              <p>{row.result.reason ?? 'The turn log does not say why.'}</p>
            </div>
            <dl className={styles.facts}>
              <div>
                <dt>Door</dt>
                <dd>{row.door}</dd>
              </div>
              <div>
                <dt>Time to reply</dt>
                <dd>{formatLatency(row.latencyMs)}</dd>
              </div>
              <div>
                <dt>Records Phil read</dt>
                <dd>{formatRecordsRead(row.citationCount)}</dd>
              </div>
            </dl>
          </>
        )}
      </aside>
    );
  },
);
