import type { PhilAgentTaskDetail } from '@api/domains/agentTasksDetail';
import { GlassButton, SkeletonRow } from '@components/ui/glass';
import { workspaceLabelForTab } from '../types';
import { TaskReviewItem } from './TaskReviewItem';
import { endReasonLine, progressLine, type TaskResultGroups } from './taskResultModel';
import styles from './taskResult.module.css';

/**
 * The body of a task result, in the order the mockup reads it (thread 13): Phil's summary, what
 * was asked, every step Phil took, what still needs the person, and what the task created.
 * Each data section renders loading, error and confirmed-empty as different states (DR-006).
 */

export interface TaskResultViewProps {
  task: PhilAgentTaskDetail;
  groups: TaskResultGroups;
  itemsLoading: boolean;
  itemsError: boolean;
  userId: string | null;
  viewerCanApprove: boolean;
  onDecided: () => void;
  onRetryItems: () => void;
}

function Steps({ task }: { task: PhilAgentTaskDetail }): JSX.Element {
  const progress = progressLine(task);
  const pending = task.status === 'running' || task.status === 'queued';
  if (task.steps.length === 0) {
    return (
      <p className={styles.muted} data-testid="task-steps-empty">
        {pending
          ? `${progress ?? 'Getting started'}. Each step shows here when the task ends.`
          : 'Phil did not record any finished steps for this task.'}
      </p>
    );
  }
  const remaining = Math.max(task.stepsTotal - task.steps.length, 0);
  return (
    <>
      <ol className={styles.steps} aria-label="Steps Phil took">
        {task.steps.map((step) => (
          <li key={step.index} className={styles.step} data-testid="task-step">
            <span className={styles.stepIndex} aria-hidden>
              {step.index + 1}
            </span>
            <span>
              <span className="sr-only">Step {step.index + 1}: </span>
              {step.summary}
            </span>
          </li>
        ))}
      </ol>
      {remaining > 0 && !pending ? (
        <p className={`${styles.muted} ${styles.stepPending}`}>
          {remaining} planned {remaining === 1 ? 'step' : 'steps'} did not run.
        </p>
      ) : null}
    </>
  );
}

function ItemsState({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}): JSX.Element | null {
  if (loading)
    return (
      <div role="status" aria-label="Loading staged changes">
        <SkeletonRow />
      </div>
    );
  if (error)
    return (
      <div role="alert" className={styles.section}>
        <p className={styles.muted}>Could not load the changes this task staged.</p>
        <GlassButton size="sm" tone="clear" onClick={onRetry}>
          Retry
        </GlassButton>
      </div>
    );
  return null;
}

export function TaskResultView(props: TaskResultViewProps): JSX.Element {
  const { task, groups, itemsLoading, itemsError } = props;
  const ended = endReasonLine(task);
  const itemsSettled = !itemsLoading && !itemsError;
  return (
    <div className={styles.body} data-testid="task-result-view">
      {task.resultSummary || ended ? (
        <section className={styles.section} aria-label="Result">
          {task.resultSummary ? <p className={styles.summary}>{task.resultSummary}</p> : null}
          {ended ? <p className={styles.muted}>{ended}</p> : null}
        </section>
      ) : null}

      <section className={styles.section} aria-labelledby="task-result-asked">
        <h3 id="task-result-asked" className={styles.eyebrow}>
          What you asked
        </h3>
        <p className={styles.asked}>{task.instructions || task.title}</p>
      </section>

      <section className={styles.section} aria-labelledby="task-result-steps">
        <h3 id="task-result-steps" className={styles.eyebrow}>
          What Phil did
        </h3>
        <Steps task={task} />
      </section>

      <section className={styles.section} aria-labelledby="task-result-needs">
        <h3 id="task-result-needs" className={styles.eyebrow}>
          What needs you
        </h3>
        <ItemsState loading={itemsLoading} error={itemsError} onRetry={props.onRetryItems} />
        {itemsSettled && groups.needsYou.length === 0 ? (
          <p className={styles.muted} data-testid="task-needs-empty">
            Nothing from this task is waiting on you.
          </p>
        ) : null}
        {groups.needsYou.length > 0 ? (
          <ul className={styles.list}>
            {groups.needsYou.map((record) => (
              <TaskReviewItem
                key={record.id}
                record={record}
                userId={props.userId}
                viewerCanApprove={props.viewerCanApprove}
                onDecided={props.onDecided}
              />
            ))}
          </ul>
        ) : null}
      </section>

      <section className={styles.section} aria-labelledby="task-result-created">
        <h3 id="task-result-created" className={styles.eyebrow}>
          What this task created
        </h3>
        {itemsSettled && groups.created.length === 0 ? (
          <p className={styles.muted} data-testid="task-created-empty">
            Nothing yet. Phil stages every change for approval before it is made.
          </p>
        ) : null}
        {groups.created.length > 0 ? (
          <ul className={styles.list}>
            {groups.created.map((record) => (
              <li key={record.id} className={styles.created} data-testid="task-created-item">
                <span>{record.title}</span>
                <span className={styles.itemWs}>{workspaceLabelForTab(record.workspaceTabId)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {groups.closed.length > 0 ? (
          <p className={styles.muted}>
            {groups.closed.length} {groups.closed.length === 1 ? 'change was' : 'changes were'}{' '}
            rejected or did not run.
          </p>
        ) : null}
      </section>
    </div>
  );
}
