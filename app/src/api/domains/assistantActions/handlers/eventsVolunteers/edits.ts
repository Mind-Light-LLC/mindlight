/**
 * Every Phil edit handler for Events and volunteers, gathered in one module
 * that `lazyEdits.ts` loads only when an approved edit runs. Keeping it out of
 * the static import graph keeps it out of eager `api.js` (`bundle:gate`).
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { auctionEditHandlers } from './auctionEdits';
import { eventEditHandlers } from './eventEdits';
import { volunteerEditHandlers } from './volunteerEdits';

export const EDIT_HANDLERS: Readonly<Record<string, AssistantActionHandler>> = {
  ...eventEditHandlers,
  ...auctionEditHandlers,
  ...volunteerEditHandlers,
};
