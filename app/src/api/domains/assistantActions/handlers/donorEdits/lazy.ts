import type {
  AssistantActionHandler,
  AssistantActionPayload,
  AssistantActionResult,
} from '../../../assistantActionsTypes';

/**
 * The eager half of Phil's donor edit handlers (PHIL-EDIT-DONORS): only the tool
 * names and a lazy wrapper. The handler code itself sits in
 * `giftHouseholdHandlers.ts` and `pledgeStewardshipHandlers.ts`, loaded with a
 * dynamic import the first time a person approves one of these cards, so it
 * stays out of the eager api.js bundle (`bundle:gate`).
 *
 * The name lists are pinned against each module's real handler keys in its test.
 * No `any`, no em dashes.
 */

export const GIFT_HOUSEHOLD_TOOL_NAMES = [
  'update_donor_gift',
  'create_donor_household',
  'update_donor_household',
  'add_household_member',
  'update_household_member',
  'add_soft_credit',
  'update_soft_credit',
] as const;

export const PLEDGE_STEWARDSHIP_TOOL_NAMES = [
  'create_donor_pledge',
  'record_pledge_installment',
  'cancel_donor_pledge',
  'set_donor_automation_active',
  'log_donor_interaction',
  'create_donor_follow_up',
] as const;

type HandlerMap = Record<string, AssistantActionHandler>;

/**
 * One handler per name that loads the real handler map on first call and
 * delegates to it. A name the loaded module lacks refuses rather than throws.
 */
export function lazyHandlers(
  names: readonly string[],
  load: () => Promise<HandlerMap>,
): HandlerMap {
  const out: HandlerMap = {};
  for (const name of names) {
    out[name] = async (
      payload: AssistantActionPayload,
      nonprofitId: string,
    ): Promise<AssistantActionResult> => {
      const handler = (await load())[name];
      if (!handler) {
        return { success: false, data: null, message: `No handler is loaded for "${name}".` };
      }
      return handler(payload, nonprofitId);
    };
  }
  return out;
}
