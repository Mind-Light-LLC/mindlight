import type { WorkspaceBuildHandoffPlan } from '@api/domains/workspaceAgency';
import { useWorkspaceDataOptional } from '@contexts/WorkspaceDataContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';
import { PhilBackgroundTaskBlock } from '../blocks/PhilBackgroundTaskBlock';
import styles from './philWorkspacePreview.module.css';

/**
 * A long workspace build handed to a background task (T33, thread 8). Create made
 * the page and its starter cards; the server's `handoff` plan names what is left.
 * With the org's `agent_tasks` flag on, the plan shows as the background task card
 * (cell C4's block): steps, an estimate and Start. Nothing runs until Start, and
 * the Start function re-checks every field. With the flag off it only says what is
 * left to do and offers no button. Rendered only inside the workspace preview,
 * which is dark behind `phil.workspace_preview`.
 */
export interface WorkspaceBuildHandoffProps {
  handoff: WorkspaceBuildHandoffPlan;
}

export const HANDOFF_LEAD = 'Phil can finish setting this up in the background.';
export const HANDOFF_NOTHING_RUNS = 'Nothing runs until you press Start.';

/** The task card block for a handoff plan. Inbox gets the end notice by default. */
export function handoffTaskBlock(plan: WorkspaceBuildHandoffPlan): PhilV3BackgroundTaskBlock {
  return {
    kind: 'background_task',
    title: plan.title,
    taskKind: plan.taskKind,
    steps: [...plan.steps],
    estimatedMinutes: plan.estimatedMinutes,
    notifyChannels: ['inbox'],
    instructions: plan.instructions,
    allowedActions: [...plan.allowedActions],
  };
}

/** One plain line about the cards the click left for the task. */
export function handedOffLine(cards: readonly string[]): string | null {
  if (cards.length === 0) return null;
  const noun = cards.length === 1 ? 'card is' : 'cards are';
  return `Not built yet, so the page opens sooner: the ${cards.join(', ')} ${noun} left for this task.`;
}

export function estimateLine(minutes: number): string {
  return minutes === 1 ? 'About 1 minute of work.' : `About ${minutes} minutes of work.`;
}

export function WorkspaceBuildHandoff({ handoff }: WorkspaceBuildHandoffProps) {
  const workspace = useWorkspaceDataOptional();
  const nonprofitId = typeof workspace?.nonprofit?.id === 'string' ? workspace.nonprofit.id : '';
  const tasksOn = useOrgFeatureFlag('agent_tasks', nonprofitId || null);
  const left = handedOffLine(handoff.handedOffCards);

  return (
    <div className={styles.receipt} data-testid="workspace-build-handoff">
      <p className={styles.note}>
        {tasksOn ? `${HANDOFF_LEAD} ${HANDOFF_NOTHING_RUNS}` : 'Left to do on this workspace:'}
      </p>
      {left ? <p className={styles.note}>{left}</p> : null}
      {tasksOn ? (
        <PhilBackgroundTaskBlock block={handoffTaskBlock(handoff)} />
      ) : (
        <>
          <ul className={styles.madeList} aria-label="Left to do">
            {handoff.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
          <p className={styles.note}>{estimateLine(handoff.estimatedMinutes)}</p>
        </>
      )}
    </div>
  );
}
