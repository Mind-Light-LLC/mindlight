import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { philNotificationsApi, type PhilNotifyPrefs } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { validateNotifyPrefs } from './notifyPrefsModel';

/**
 * Signed-in operator's Phil notification preferences for the active workspace
 * (`public.phil_notify_prefs`, AO6 Part 2).
 *
 * A missing database row resolves cleanly to `PHIL_NOTIFY_PREFS_DEFAULTS` on
 * read. A failed read blocks saving so defaults are never written over an
 * unreadable existing preference row.
 */

export interface PhilNotifyPrefsState {
  prefs: PhilNotifyPrefs | null;
  loading: boolean;
  loadError: boolean;
  saving: boolean;
  saveError: string | null;
  save: (next: PhilNotifyPrefs) => Promise<boolean>;
  /** Refetches notification preferences, used by card error-state retry buttons. */
  retry?: () => void;
}

export function philNotifyPrefsQueryKey(nonprofitId: string) {
  return ['workspace', nonprofitId, 'philNotifyPrefs'] as const;
}

export function usePhilNotifyPrefs(enabled = true): PhilNotifyPrefsState {
  const { nonprofit } = useWorkspaceData();
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: philNotifyPrefsQueryKey(nonprofitId),
    queryFn: async (): Promise<PhilNotifyPrefs> => {
      const result = await philNotificationsApi.getPrefs(nonprofitId);
      if (result.error || !result.data) {
        throw result.error ?? new Error('Notification preferences unavailable');
      }
      return result.data;
    },
    enabled: enabled && Boolean(nonprofitId),
    staleTime: 60_000,
  });

  const save = useCallback(
    async (next: PhilNotifyPrefs): Promise<boolean> => {
      if (!nonprofitId || query.isError || !query.data) {
        setSaveError('Load your current preferences before saving changes.');
        return false;
      }
      const problem = validateNotifyPrefs(next);
      if (problem) {
        setSaveError(problem);
        return false;
      }
      setSaving(true);
      setSaveError(null);
      try {
        const result = await philNotificationsApi.savePrefs(nonprofitId, next);
        if (result.error || !result.data) {
          setSaveError(
            result.error?.message || 'Your preferences were not saved. Try again in a moment.',
          );
          return false;
        }
        queryClient.setQueryData<PhilNotifyPrefs>(
          philNotifyPrefsQueryKey(nonprofitId),
          result.data,
        );
        return true;
      } catch {
        setSaveError('Your preferences were not saved. Try again in a moment.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [nonprofitId, query.data, query.isError, queryClient],
  );

  return {
    prefs: query.data ?? null,
    loading: enabled && Boolean(nonprofitId) && query.isLoading,
    loadError: query.isError,
    saving,
    saveError,
    save,
    retry: () => {
      void query.refetch();
    },
  };
}
