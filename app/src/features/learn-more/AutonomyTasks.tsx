import { useState } from 'react';
import { AUTONOMY_LEVELS, TASKS } from './learnMoreContent';
import type { Autonomy, TaskCard } from './learnMoreContent';
import styles from './learnMore.module.css';

function TaskControl({ task }: { task: TaskCard }): JSX.Element {
  const [level, setLevel] = useState<Autonomy>(task.initial);
  const current = AUTONOMY_LEVELS.find((l) => l.id === level) ?? AUTONOMY_LEVELS[0];
  return (
    <div className={styles.task} data-testid={`learn-more-task-${task.id}`}>
      <div>
        <h3 className={styles.cardTitle}>{task.title}</h3>
        <p className={styles.muted} style={{ margin: '0.3rem 0 0' }}>
          {task.detail}
        </p>
      </div>
      <div
        className={styles.segmented}
        role="radiogroup"
        aria-label={`How Phil handles ${task.title.toLowerCase()}`}
      >
        {AUTONOMY_LEVELS.map((l) => {
          const checked = l.id === level;
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={checked}
              className={`${styles.seg} ${checked ? styles.segActive : ''}`}
              onClick={() => setLevel(l.id)}
            >
              {l.label}
            </button>
          );
        })}
      </div>
      <p className={styles.levelLine} aria-live="polite">
        {current.line}
      </p>
    </div>
  );
}

/** Tasks you choose, each with the control you choose. */
export function AutonomyTasks(): JSX.Element {
  return (
    <div className={styles.tasks}>
      {TASKS.map((task) => (
        <TaskControl key={task.id} task={task} />
      ))}
    </div>
  );
}
