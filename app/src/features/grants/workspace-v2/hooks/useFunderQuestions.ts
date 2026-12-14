import { useQuery } from '@tanstack/react-query';
import { grantsApi } from '@api';

/**
 * The funder's own questions, as the NOFO extraction stored them on the linked
 * opportunity, for one application. Read through `@api` under the signed-in
 * user's RLS; returns null until loaded, and null when there is nothing stored.
 *
 * WHY THIS EXISTS. A scaffolded grant carries every question as a section, so
 * the Answer Studio reads those. A bare one (the pre-unification intake, or a
 * scaffold that failed mid-intake) had no sections and got NOTHING here, so the
 * Studio fell back to its answer KEYS and a director read `q_need` as a heading
 * on their own grant (2026-09-24). The parse was already paid for; this reads it
 * back. Only enabled for the bare case, so a scaffolded grant costs no request.
 */
export function useFunderQuestions(
  applicationId: string | null | undefined,
  enabled: boolean,
): unknown[] | null {
  const appId = applicationId ?? '';
  const query = useQuery({
    queryKey: ['grants', 'funder-questions', appId],
    enabled: enabled && Boolean(appId),
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<unknown[]> => {
      const { data, error } = await grantsApi.readFunderQuestions(appId);
      if (error) throw new Error(error.message);
      return data;
    },
  });
  return query.data ?? null;
}
