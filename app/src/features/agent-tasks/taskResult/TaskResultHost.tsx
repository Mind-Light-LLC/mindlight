import { useContext, useMemo, useState, type FormEvent } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { ArrowUp, CornerDownRight } from 'lucide-react';
import { Badge, Modal } from '@components/ui';
import { GlassButton, SkeletonRow } from '@components/ui/glass';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { TaskResultView } from './TaskResultView';
import {
  askPhilPrompt,
  followUpChips,
  groupTaskWorkItems,
  taskMetaLine,
  taskStatusChip,
} from './taskResultModel';
import { useTaskParam } from './taskParam';
import { useTaskResult } from './useTaskResult';
import styles from './taskResult.module.css';

/**
 * `/dashboard?task=<id>` opens one background task in a Phil-sized window: the result when it is
 * done, the live state while it runs, and why it ended when it stopped or failed (cell C5).
 *
 * Mounted once in the scene shell beside the other global hosts. Renders nothing unless the org
 * has the `agent_tasks` flag on and the URL names a task. A task that is not the viewer's (RLS
 * returns no row) shows only a not-found line: no title, no steps, no staged changes.
 *
 * Asking Phil hands the question and the task's id to the Phil window through the same
 * `open-phil` event every workspace uses, then closes this view.
 */

export interface TaskResultHostProps {
  nonprofitId: string | null;
  userId: string | null;
}

function openPhilWith(prompt: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: { prompt, modeKey: 'phil', submitImmediately: true },
    }),
  );
}

export function TaskResultHost({ nonprofitId, userId }: TaskResultHostProps): JSX.Element | null {
  const orgId = nonprofitId?.trim() ?? '';
  const { taskId, close } = useTaskParam();
  const flagOn = useOrgFeatureFlag('agent_tasks', orgId || null);
  const hasQueryClient = Boolean(useContext(QueryClientContext));
  // Nothing is read, and no query hook runs, until the flag is on and the URL names a task.
  if (!flagOn || !taskId || !orgId || !hasQueryClient) return null;
  return <TaskResultWindow taskId={taskId} orgId={orgId} userId={userId} close={close} />;
}

interface TaskResultWindowProps {
  taskId: string;
  orgId: string;
  userId: string | null;
  close: () => void;
}

function TaskResultWindow({ taskId, orgId, userId, close }: TaskResultWindowProps): JSX.Element {
  const viewerCanApprove = useWorkspace().isAdminOrFounder === true;
  const state = useTaskResult(taskId, orgId, viewerCanApprove, true);
  const groups = useMemo(() => groupTaskWorkItems(state.records), [state.records]);
  const [question, setQuestion] = useState('');
  const task = state.task;

  const ask = (text: string): void => {
    if (!task || !text.trim()) return;
    openPhilWith(askPhilPrompt(task, text));
    setQuestion('');
    close();
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    ask(question);
  };

  const chip = task ? taskStatusChip(task.status) : null;
  return (
    <Modal isOpen onClose={close} size="lg" layer="workspaceDialog">
      <Modal.Header
        title={task ? `Task · ${task.title}` : 'Task'}
        subtitle={task ? taskMetaLine(task) : undefined}
        onClose={close}
      >
        {chip ? (
          <Badge variant={chip.tone} size="sm" aria-label={`Status: ${chip.label}`}>
            {chip.label}
          </Badge>
        ) : null}
      </Modal.Header>
      <Modal.Body scrollable>
        {state.loading ? (
          <div role="status" aria-label="Loading task">
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : state.error ? (
          <div role="alert" className={styles.section}>
            <p className={styles.muted}>Could not load this task right now.</p>
            <GlassButton size="sm" tone="clear" onClick={state.refetch}>
              Retry
            </GlassButton>
          </div>
        ) : !task ? (
          <p role="status" className={styles.muted} data-testid="task-result-missing">
            This task is not available. It may have been removed, or it belongs to someone else.
          </p>
        ) : (
          <TaskResultView
            task={task}
            groups={groups}
            itemsLoading={state.itemsLoading}
            itemsError={state.itemsError}
            userId={userId}
            viewerCanApprove={viewerCanApprove}
            onDecided={state.refetch}
            onRetryItems={state.refetch}
          />
        )}
      </Modal.Body>
      {task ? (
        <Modal.Footer>
          <div className={styles.footer}>
            <div className={styles.chips} aria-label="Follow-up questions">
              {followUpChips(task, groups.needsYou.length).map((label) => (
                <GlassButton key={label} size="sm" tone="clear" onClick={() => ask(label)}>
                  <CornerDownRight size={13} aria-hidden /> {label}
                </GlassButton>
              ))}
            </div>
            <form className={styles.ask} onSubmit={onSubmit}>
              <input
                className={styles.askInput}
                aria-label="Ask Phil about this task"
                placeholder="Ask about this result..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <GlassButton
                type="submit"
                size="sm"
                tone="gold"
                aria-label="Send to Phil"
                disabled={!question.trim()}
              >
                <ArrowUp size={14} aria-hidden />
              </GlassButton>
            </form>
          </div>
        </Modal.Footer>
      ) : null}
    </Modal>
  );
}
