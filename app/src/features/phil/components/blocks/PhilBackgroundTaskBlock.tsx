import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { philNotificationsApi, type PhilNotifyPrefs } from '@api';
import { useWorkspaceDataOptional } from '@contexts/WorkspaceDataContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';
import { useAgentTask } from '../../hooks/useAgentTasks';
import {
  contractChannels,
  offeredChannels,
  stepLabels,
} from './backgroundTask/backgroundTaskModel';
import {
  WithFollowPath,
  useBackgroundTaskStart,
  type FollowPath,
} from './backgroundTask/backgroundTaskSupport';
import { BackgroundTaskPlan } from './backgroundTask/BackgroundTaskPlan';
import { BackgroundTaskProgress } from './backgroundTask/BackgroundTaskProgress';

/**
 * A long task Phil proposed to run after the chat closes (`background_task` block, cell C4 of
 * the background agent tasks plan).
 *
 * Before Start it is the plan: steps, estimated time, and the alert chips, which offer text and
 * email only where the person turned them on in `phil_notify_prefs` (Inbox always gets the
 * notice). Start calls `agent-task-start`; that click is the confirmation. After Start it reads
 * the task row live and offers Stop while it runs and the result once it ends.
 *
 * Dark behind the org's `agent_tasks` flag: off, or with no workspace, it renders nothing.
 */
export interface PhilBackgroundTaskBlockProps {
  block: PhilV3BackgroundTaskBlock;
  'data-testid'?: string;
}

const fallbackQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** Same cache key as the inbox's delivery preferences, so a save there updates the chips. */
function useNotifyPrefs(nonprofitId: string, enabled: boolean) {
  const client = useContext(QueryClientContext) ?? fallbackQueryClient;
  return useQuery(
    {
      queryKey: ['workspace', nonprofitId, 'philNotifyPrefs'],
      queryFn: async (): Promise<PhilNotifyPrefs> => {
        const result = await philNotificationsApi.getPrefs(nonprofitId);
        if (result.error || !result.data) {
          throw result.error ?? new Error('Notification preferences unavailable');
        }
        return result.data;
      },
      enabled,
      staleTime: 60_000,
      retry: 1,
    },
    client,
  );
}

function BackgroundTaskCard({
  block,
  nonprofitId,
  follow,
}: {
  block: PhilV3BackgroundTaskBlock;
  nonprofitId: string;
  follow: FollowPath;
}) {
  const start = useBackgroundTaskStart(block, nonprofitId);
  const live = useAgentTask(nonprofitId, start.taskId, Boolean(start.taskId));
  const prefs = useNotifyPrefs(nonprofitId, !start.taskId);

  if (start.taskId) {
    return (
      <BackgroundTaskProgress
        taskId={start.taskId}
        title={block.title}
        labels={stepLabels(block)}
        estimatedMinutes={block.estimatedMinutes > 0 ? block.estimatedMinutes : null}
        task={live.task}
        onStop={live.requestStop}
        follow={follow}
      />
    );
  }
  return (
    <BackgroundTaskPlan
      block={block}
      offered={offeredChannels(prefs.data ?? null)}
      prefsLoading={prefs.isPending}
      starting={start.starting}
      error={start.error}
      onStart={(choice) => void start.start(contractChannels(choice, prefs.data ?? null))}
      follow={follow}
    />
  );
}

export function PhilBackgroundTaskBlock({ block }: PhilBackgroundTaskBlockProps) {
  const workspace = useWorkspaceDataOptional();
  const nonprofitId = typeof workspace?.nonprofit?.id === 'string' ? workspace.nonprofit.id : '';
  const enabled = useOrgFeatureFlag('agent_tasks', nonprofitId || null);
  if (!enabled || !nonprofitId) return null;
  return (
    <WithFollowPath>
      {(follow) => <BackgroundTaskCard block={block} nonprofitId={nonprofitId} follow={follow} />}
    </WithFollowPath>
  );
}
