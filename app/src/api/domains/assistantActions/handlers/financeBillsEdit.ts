/**
 * Finance bills handler bodies (area cell PHIL-EDIT-FINANCE-BILLS, 2026-11-25): the
 * client write behind each finance bills tool Phil can stage. Loaded lazily by
 * `financeBills.ts`, so none of this sits in eager api.js. Vendors live here; vendor
 * invoices and expense requests in their sibling files.
 *
 * Every handler writes only on the post-approval path (`isApprovedRun`), only inside
 * the caller's organization, and refuses a stale approval (`staleRefusal`). Edits
 * never delete: there is no delete tool. None of these handlers moves money, calls a
 * payment provider, or touches Stripe.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler, AssistantActionPayload } from '../../assistantActionsTypes';
import type { TablesUpdate } from '@/types/supabase';
import { financeBillsStore } from './financeBillsStore';
import { financeBillsInvoiceHandlers } from './financeBillsInvoices';
import { financeBillsExpenseHandlers } from './financeBillsExpenses';
import {
  NEEDS_APPROVAL,
  idArg,
  isApprovedRun,
  refuse,
  staleRefusal,
  textArg,
} from './financeBillsGuard';

const VENDOR_CATEGORIES = new Set([
  'professional_services',
  'creative_services',
  'technology',
  'food_catering',
  'facilities',
  'office_supplies',
  'insurance',
  'printing_marketing',
  'travel',
  'other',
]);
const PAYMENT_TERMS = new Set(['due_on_receipt', 'net_15', 'net_30', 'net_60']);
const W9_STATUSES = new Set(['not_collected', 'requested', 'on_file', 'expired']);

/** Staged arg key -> vendors column (identical names; kept explicit for the stale check). */
const VENDOR_EDIT_COLUMNS: Readonly<Record<string, string>> = {
  category: 'category',
  contact_name: 'contact_name',
  contact_email: 'contact_email',
  contact_phone: 'contact_phone',
  payment_terms: 'payment_terms',
  w9_status: 'w9_status',
  notes: 'notes',
};

const CLEARABLE = new Set(['contact_name', 'contact_email', 'contact_phone', 'notes']);

function pick(payload: AssistantActionPayload, key: string, allowed: Set<string>): string | null {
  const value = textArg(payload, key);
  return value && allowed.has(value) ? value : null;
}

/** The vendor fields this payload changes, or an error naming the bad field. */
function vendorChanges(payload: AssistantActionPayload): {
  values: TablesUpdate<'vendors'>;
  error: string | null;
} {
  const values: TablesUpdate<'vendors'> = {};
  const enums: Array<[keyof TablesUpdate<'vendors'>, Set<string>]> = [
    ['category', VENDOR_CATEGORIES],
    ['payment_terms', PAYMENT_TERMS],
    ['w9_status', W9_STATUSES],
  ];
  for (const [key, allowed] of enums) {
    if (!(key in payload)) continue;
    const value = pick(payload, key, allowed);
    if (!value) return { values, error: `"${String(payload[key])}" is not a valid ${key}.` };
    Object.assign(values, { [key]: value });
  }
  for (const key of CLEARABLE) {
    if (!(key in payload) || typeof payload[key] !== 'string') continue;
    Object.assign(values, { [key]: textArg(payload, key) });
  }
  return { values, error: null };
}

const vendorUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  const vendorId = idArg(payload, 'vendor_id');
  if (!vendorId || !nonprofitId) return refuse('Which vendor? Nothing changed.');
  const { values, error } = vendorChanges(payload);
  if (error) return refuse(`${error} Nothing changed.`);
  if (Object.keys(values).length === 0) return refuse('There was nothing to change.');

  const current = await financeBillsStore.readVendor(vendorId, nonprofitId);
  if (current.error) return refuse('Could not confirm the current vendor. Nothing changed.');
  if (!current.row) return refuse('That vendor is not in this workspace. Nothing changed.');
  const stale = staleRefusal(payload, current.row, VENDOR_EDIT_COLUMNS);
  if (stale) return refuse(stale);

  const saved = await financeBillsStore.updateVendor(vendorId, nonprofitId, values);
  if (saved.error || !saved.row) {
    return refuse(`The vendor was not saved: ${saved.error ?? 'no row was updated'}.`);
  }
  const name = typeof current.row.name === 'string' ? current.row.name : 'The vendor';
  return { success: true, data: saved.row, message: `**${name}** is updated.` };
};

const vendorCreate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  const name = textArg(payload, 'name');
  if (!name || !nonprofitId) return refuse('A vendor needs a name. Nothing was added.');
  const { values, error } = vendorChanges(payload);
  if (error) return refuse(`${error} Nothing was added.`);
  const saved = await financeBillsStore.insertVendor({
    nonprofit_id: nonprofitId,
    name,
    category: values.category ?? 'other',
    contact_name: values.contact_name ?? null,
    contact_email: values.contact_email ?? null,
    contact_phone: values.contact_phone ?? null,
    payment_terms: values.payment_terms ?? 'net_30',
    w9_status: values.w9_status ?? 'not_collected',
    notes: values.notes ?? null,
  });
  if (saved.error || !saved.row) {
    return refuse(`The vendor was not added: ${saved.error ?? 'no row was returned'}.`);
  }
  return { success: true, data: saved.row, message: `**${name}** is in your vendor directory.` };
};

export const financeBillsEditHandlers: Record<string, AssistantActionHandler> = {
  vendor_create: vendorCreate,
  vendor_update: vendorUpdate,
  ...financeBillsInvoiceHandlers,
  ...financeBillsExpenseHandlers,
};
