/**
 * The calendar-matrix and kanban-board bodies. Each event and each card is a button that
 * reports its id through `onSelectItem`; neither writes. Columns and lanes scroll on
 * their own so a busy day never pushes the surface wider than its shape.
 */
import { ClampText } from './expandedParts';
import type { CalendarMatrixModel, KanbanBoardModel } from './expandedTypes';
import styles from './expandedBodies.module.css';

export function CalendarMatrixBody({
  model,
  onSelectItem,
}: {
  model: CalendarMatrixModel;
  onSelectItem?: (itemId: string) => void;
}) {
  return (
    <div className={styles.bodyPad} data-testid="expanded-calendar-matrix">
      <div
        className={styles.calendarGrid}
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, model.columns.length)}, minmax(0, 1fr))`,
        }}
      >
        {model.columns.map((col) => (
          <div
            key={col.id}
            className={col.today ? `${styles.dayCol} ${styles.dayToday}` : styles.dayCol}
          >
            <div className={styles.dayHead} data-stencil-bubble="">
              <span className={styles.dayLabel}>{col.dayLabel}</span>
              <span className={styles.dayNum}>{col.dateLabel}</span>
            </div>
            {col.events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                className={ev.accent ? `${styles.event} ${styles.eventAccent}` : styles.event}
                data-stencil-bubble=""
                onClick={() => onSelectItem?.(ev.id)}
              >
                <span className={styles.eventTime}>{ev.time}</span>
                <span className={styles.clamp2}>{ev.title}</span>
                <ClampText className={styles.tag} text={ev.tag} slot="chip" />
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className={styles.footer}>{model.summary}</p>
    </div>
  );
}

export function KanbanBoardBody({
  model,
  onSelectItem,
}: {
  model: KanbanBoardModel;
  onSelectItem?: (itemId: string) => void;
}) {
  return (
    <div
      className={`${styles.bodyPad} ${styles.kanban}`}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, model.lanes.length)}, minmax(0, 1fr))` }}
      data-testid="expanded-kanban-board"
    >
      {model.lanes.map((lane) => (
        <section
          key={lane.id}
          className={lane.active ? `${styles.lane} ${styles.laneActive}` : styles.lane}
          aria-label={lane.title}
        >
          <header className={styles.laneHead} data-stencil-bubble="">
            <ClampText className={styles.laneTitle} text={lane.title} slot="eyebrow" />
            <span className={styles.amount}>{lane.totalLabel}</span>
          </header>
          {lane.cards.map((c) => (
            <button
              key={c.id}
              type="button"
              className={styles.kanbanCard}
              data-stencil-bubble=""
              onClick={() => onSelectItem?.(c.id)}
            >
              <span className={styles.clamp2}>{c.title}</span>
              <span className={styles.subClamp}>{c.subtitle}</span>
              <span className={styles.cardFoot}>
                <ClampText className={styles.tag} text={c.tag} slot="chip" />
                <span className={styles.amount}>{c.amount}</span>
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
