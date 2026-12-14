import api from '@api/client';
import { PHIL_OPS_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';

/**
 * Routes every non-chat Phil action to `PHIL_OPS_SUPABASE_FUNCTION` (`phil-ops`):
 * governance + runtime reads plus the platform actions (API keys, webhook
 * subscriptions, context bundle, memory-capture-from-turn). The legacy `phil-api`
 * function was retired in the 2026-06-17 cutover; Phil chat is v3-only.
 *
 * Prefer `intelligenceApi`; use `invokePhilAction` only from intelligence domain modules.
 */
export const invokePhilAction = async (action: string, payload: Record<string, unknown> = {}) => {
  const result = await api.invoke(PHIL_OPS_SUPABASE_FUNCTION, { action, ...payload });
  return { data: result.data, error: result.error };
};

export { PHIL_OPS_ACTIONS, PHIL_OPS_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';
