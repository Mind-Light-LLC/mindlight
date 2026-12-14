import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { intelligenceApi } from '@api';
import { buildPhilGreeting, getLocalDayStamp } from '../runtime/personalization';
import type { NonprofitLite, UserLite } from './philViewLogicConstants';

interface UsePhilGreetingCallbacksArgs {
  nonprofit: NonprofitLite;
  user: UserLite;
  assistantRuntime: unknown;
  setAssistantRuntime: Dispatch<SetStateAction<unknown>>;
}

export function usePhilGreetingCallbacks({
  nonprofit,
  user,
  assistantRuntime,
  setAssistantRuntime,
}: UsePhilGreetingCallbacksArgs) {
  const persistGreetingUsage = useCallback(
    async (variantKey: string, runtimeOverride: unknown = assistantRuntime) => {
      if (!nonprofit?.id || !user?.id || !variantKey) return;

      const memberContext =
        (runtimeOverride as { memberContext?: Record<string, unknown> } | null)?.memberContext ||
        {};

      await intelligenceApi
        .upsertPhilMemberContext({
          nonprofit_id: nonprofit.id,
          profile_id: user.id,
          team_member_id: (memberContext.team_member_id as string | null) || null,
          role_summary: (memberContext.role_summary as string | null) || null,
          responsibilities: (memberContext.responsibilities as string[]) || [],
          typical_tasks: (memberContext.typical_tasks as string[]) || [],
          support_preferences: (memberContext.support_preferences as Record<string, unknown>) || {},
          interaction_summary: (memberContext.interaction_summary as string | null) || null,
          last_daily_greeting_on: getLocalDayStamp(new Date()),
          last_greeting_variant_key: variantKey,
        })
        .catch(() => {});

      setAssistantRuntime((current: unknown) => {
        if (!current || typeof current !== 'object') return current;
        const cur = current as Record<string, unknown>;
        const mc = (cur.memberContext as Record<string, unknown> | undefined) || {};
        return {
          ...cur,
          memberContext: {
            ...mc,
            last_daily_greeting_on: getLocalDayStamp(new Date()),
            last_greeting_variant_key: variantKey,
          },
        };
      });
    },
    [assistantRuntime, nonprofit?.id, setAssistantRuntime, user?.id],
  );

  const buildWelcomeMessage = useCallback(
    (mode: 'daily' | 'reentry' = 'daily', runtimeOverride: unknown = assistantRuntime) =>
      buildPhilGreeting({
        user,
        userProfile: (runtimeOverride as { userProfile?: unknown } | null)?.userProfile,
        mode,
      }),
    [assistantRuntime, user],
  );

  return { persistGreetingUsage, buildWelcomeMessage };
}
