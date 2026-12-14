import React, { useEffect, useRef, useState } from 'react';
import styles from './MindLightScheduler.module.css';
import type { useCalendlySchedule } from './useCalendlySchedule';

/** Four rows of the two-column time grid, so a busy day opens without stretching the panel. */
const VISIBLE_SLOT_COUNT = 8;

export interface SchedulerPickerColumnsProps {
  sched: ReturnType<typeof useCalendlySchedule>;
}

export const SchedulerPickerColumns: React.FC<SchedulerPickerColumnsProps> = ({ sched }) => {
  const { activeDay, days, selectedSlot, windowOffsetDays, rangeLabel, timeZoneShort } = sched;
  // The day whose later times are showing. Every other day opens folded to the first few.
  const [revealedDayKey, setRevealedDayKey] = useState<string | null>(null);
  const firstRevealedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // The reveal button leaves with the click, so focus moves to the first time it uncovered.
    if (revealedDayKey) firstRevealedRef.current?.focus();
  }, [revealedDayKey]);

  if (!activeDay) return null;

  const showAll = revealedDayKey === activeDay.dateKey;
  const shownSlots = showAll ? activeDay.slots : activeDay.slots.slice(0, VISIBLE_SLOT_COUNT);
  const hiddenCount = activeDay.slots.length - shownSlots.length;

  return (
    <>
      <div className={styles.col}>
        <div className={styles.colHead}>
          <span className={styles.stepLabel}>1. Choose a day</span>
          <div className={styles.rangeNav}>
            <button
              type="button"
              className={`${styles.glassBtn} ${styles.iconStepBtn}`}
              onClick={() => sched.stepWeek(-7)}
              disabled={windowOffsetDays === 0}
              aria-label="Previous 7 days"
            >
              &lsaquo;
            </button>
            <span className={styles.tzTag}>{rangeLabel}</span>
            <button
              type="button"
              className={`${styles.glassBtn} ${styles.iconStepBtn}`}
              onClick={() => sched.stepWeek(7)}
              disabled={windowOffsetDays >= 28}
              aria-label="Next 7 days"
            >
              &rsaquo;
            </button>
          </div>
        </div>

        <div className={styles.dayGrid} role="group" aria-label="Available days">
          {days.map((day) => {
            const isSelected = day.dateKey === activeDay.dateKey;
            return (
              <button
                key={day.dateKey}
                type="button"
                aria-pressed={isSelected}
                className={`${styles.glassBtn} ${styles.dayCard} ${isSelected ? styles.activeChoice : ''}`}
                onClick={() => sched.selectDay(day.dateKey)}
              >
                <span className={styles.dayDow}>{day.weekdayShort}</span>
                <span className={styles.dayNum}>{day.monthDayLabel}</span>
                <span className={styles.dayCount}>
                  {day.slots.length} {day.slots.length === 1 ? 'slot' : 'slots'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.col}>
        <div className={styles.colHead}>
          <span className={styles.stepLabel}>2. Pick a time</span>
          <span className={styles.tzTag}>{activeDay.fullDateLabel}</span>
        </div>

        <div className={styles.slotGrid} role="group" aria-label="Available time slots">
          {shownSlots.map((slot, index) => {
            const isSelected = slot.startTime === selectedSlot?.startTime;
            return (
              <button
                key={slot.startTime}
                ref={index === VISIBLE_SLOT_COUNT ? firstRevealedRef : undefined}
                type="button"
                aria-pressed={isSelected}
                className={`${styles.glassBtn} ${styles.slotChip} ${isSelected ? styles.activeChoice : ''}`}
                onClick={() => sched.selectSlot(slot.startTime)}
              >
                {slot.timeLabel}
              </button>
            );
          })}
        </div>
        {hiddenCount > 0 && (
          <button
            type="button"
            className={`${styles.glassBtn} ${styles.moreSlotsBtn}`}
            onClick={() => setRevealedDayKey(activeDay.dateKey)}
          >
            Show {hiddenCount} more {hiddenCount === 1 ? 'time' : 'times'}
          </button>
        )}
        <p className={styles.tzTag}>Times shown in {timeZoneShort}.</p>
      </div>
    </>
  );
};
