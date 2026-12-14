/**
 * Persist a single question's answer into `nonprofit_grant_applications.question_answers`.
 *
 * Data access is ONLY via `@api` (`grantsApi.updateApplication`); this features
 * file never imports `@lib/supabaseClient`. The write touches ONLY the
 * `question_answers` column: it never writes `status`, `amount_*`, or any
 * money / approval column, so it cannot fire the grant-status trigger. The
 * mutation merges the one edited answer into the current map (read from the
 * application row) and writes the merged map back, then invalidates the
 * application cache so the workspace re-reads.
 *
 * All writes run as the signed-in user under RLS; there is no service-role path.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { grantsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';
import { countWords } from '../grant/answers/answerModel';

/** One question's answer value as written into the `question_answers` map. */
export interface AnswerEntryWrite {
  content: string;
  word_count: number;
}

export interface UseAnswerDraft {
  /** Persist one question's content; merges into the current map and writes it back. */
  saveAnswer: (questionId: string, content: string) => Promise<void>;
  /** True while a save is in flight. */
  saving: boolean;
  /** The last save error message, or null. */
  error: string | null;
}

/** Read the current `question_answers` map as a plain record (tolerant of shape). */
function currentMap(questionAnswers: unknown): Record<string, unknown> {
  if (questionAnswers && typeof questionAnswers === 'object' && !Array.isArray(questionAnswers)) {
    return { ...(questionAnswers as Record<string, unknown>) };
  }
  return {};
}

/**
 * Persist answers for one application. `nonprofitId` is used only to invalidate
 * the org's application list cache; the update itself is keyed by application id
 * and RLS-checked.
 */
export function useAnswerDraft(
  applicationId: string | null | undefined,
  nonprofitId: string | null | undefined,
  currentQuestionAnswers: unknown,
): UseAnswerDraft {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (vars: { questionId: string; content: string }): Promise<void> => {
      if (!applicationId) throw new Error('No application selected');
      const next = currentMap(currentQuestionAnswers);
      const entry: AnswerEntryWrite = {
        content: vars.content,
        word_count: countWords(vars.content),
      };
      next[vars.questionId] = entry;
      // ONLY question_answers is written: no status, no money, no approval columns.
      const { error } = await grantsApi.updateApplication(applicationId, {
        question_answers: next,
      });
      if (error) throw new Error(error.message ?? 'Could not save the answer');
    },
    onSuccess: () => {
      if (nonprofitId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.grants.applications(nonprofitId),
        });
      }
    },
  });

  return {
    saveAnswer: (questionId, content) => mutation.mutateAsync({ questionId, content }),
    saving: mutation.isPending,
    error: (mutation.error as Error | null)?.message ?? null,
  };
}
