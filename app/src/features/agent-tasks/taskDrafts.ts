import { useQuery } from '@tanstack/react-query';
import { taskDraftFeed, type TaskDraftRow } from '@api';
import { workspaceLabelForTab } from './types';

/**
 * Drafts from widget tasks at Suggest, for the Tasks pane.
 *
 * A Suggest run proposes and writes nothing else, so its draft is shown here
 * beside the approvals rather than staged as one. "Ask Phil to do this" hands
 * the draft to Phil, which stages whatever it would change through the normal
 * approval path; "Not now" sets it aside for this viewer, like an approval.
 */

const BACKSTOP_REFETCH_MS = 60_000;

/** Stable id in the same space as ledger records, so set-aside can hold both. */
export const draftRecordId = (draft: TaskDraftRow): string => `task_run:${draft.runId}`;

export interface TaskDraftsState {
  drafts: TaskDraftRow[];
  loading: boolean;
  error: boolean;
  refetch: () => void;
}

export function useTaskDrafts(nonprofitId: string): TaskDraftsState {
  const query = useQuery({
    queryKey: ['workspace', nonprofitId, 'taskRuns', 'taskDrafts'],
    queryFn: async () => {
      const result = await taskDraftFeed.listTaskDrafts(nonprofitId);
      if (result.error) throw result.error;
      return result.data;
    },
    enabled: Boolean(nonprofitId),
    refetchInterval: BACKSTOP_REFETCH_MS,
    refetchIntervalInBackground: false,
  });
  return {
    drafts: query.data ?? [],
    loading: query.isLoading,
    error: query.isError,
    refetch: () => void query.refetch(),
  };
}

/** What Phil is asked when someone acts on a draft. Phil stages; it never runs on its own. */
export function draftPromptFor(draft: TaskDraftRow): string {
  const where = workspaceLabelForTab(draft.tab ?? 'phil');
  return (
    `My ${where} task "${draft.title}" drafted this: ${draft.draft} ` +
    "Help me act on it. Check it against today's records, then stage anything it would change for my approval."
  );
}
