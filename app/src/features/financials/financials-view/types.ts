// quickbooks_realm_id was removed 2026-08-17: the column exists in no
// migration and no generated type, so every read of it was permanently
// undefined. QuickBooks connection truth comes from integration_connectors.
export type FinancialsNonprofit = Record<string, unknown> & {
  id?: string;
  name?: string;
  verification_status?: string | null;
  charges_enabled?: boolean | null;
  stripe_account_id?: string | null;
};
