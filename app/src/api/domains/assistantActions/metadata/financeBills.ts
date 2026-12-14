/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/financeBills.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 *
 * Every finance bills tool runs on the client (`handlers/financeBills*.ts`) after
 * approval. The access check mirrors the existing `sid-*` finance writes: the
 * `feature:financial_command_center` capability the bills tables' RLS follows, and
 * a role tier floor of 2 (finance, development and program directors and above).
 * Vendors and vendor bills route to the `financials.vendors` seat, expense
 * requests to `financials.expenses`.
 */

import type { ClientToolMetaMap } from './types.ts';

export const FINANCE_BILLS_CLIENT_META: ClientToolMetaMap = {
  vendor_create: {
    runs: 'client',
    capabilityKey: 'financials.vendors',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  vendor_update: {
    runs: 'client',
    capabilityKey: 'financials.vendors',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  vendor_invoice_create: {
    runs: 'client',
    capabilityKey: 'financials.vendors',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  vendor_invoice_update: {
    runs: 'client',
    capabilityKey: 'financials.vendors',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  vendor_invoice_approve: {
    runs: 'client',
    capabilityKey: 'financials.vendors',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  vendor_invoice_mark_paid: {
    runs: 'client',
    capabilityKey: 'financials.vendors',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  expense_request_create: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  expense_request_approve: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  expense_request_reject: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
};
