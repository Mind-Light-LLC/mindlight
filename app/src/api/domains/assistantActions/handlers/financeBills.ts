/**
 * Finance bills handlers (area cell PHIL-EDIT-FINANCE-BILLS, 2026-11-25), as the
 * registry sees them: one thin entry per tool that loads the real handler on first
 * use. The bodies, their guards and their store live in `financeBillsEdit.ts` and
 * its siblings, which are split out of eager api.js because they run only after a
 * person approves the card.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler } from '../../assistantActionsTypes';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edit = () => import('./financeBillsEdit');

export const FINANCE_BILLS_ACTIONS = [
  'vendor_create',
  'vendor_update',
  'vendor_invoice_create',
  'vendor_invoice_update',
  'vendor_invoice_approve',
  'vendor_invoice_mark_paid',
  'expense_request_create',
  'expense_request_approve',
  'expense_request_reject',
] as const;

function lazy(name: string): AssistantActionHandler {
  return async (payload, nonprofitId) => {
    const handler = (await edit()).financeBillsEditHandlers[name];
    if (!handler) {
      return { success: false, data: null, message: `No handler for ${name}. Nothing changed.` };
    }
    return handler(payload, nonprofitId);
  };
}

export const financeBillsHandlers: Record<string, AssistantActionHandler> = Object.fromEntries(
  FINANCE_BILLS_ACTIONS.map((name) => [name, lazy(name)]),
);
