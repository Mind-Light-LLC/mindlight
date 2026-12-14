/**
 * Pure reconciliation, cursor-checkpoint, and row-coercion helpers for
 * `ConnectorImportStore`. Kept separate from the Supabase I/O boundary in
 * `store.ts`. No `any`, no em dashes.
 */

import {
  CONNECTOR_IMPORT_KIND,
  type ImportCounts,
  type ImportCursor,
  type QuarantinedRecord,
} from './types.ts';

export function rec(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function displayName(row: Record<string, unknown>): string | null {
  const full = [text(row.first_name), text(row.last_name)].filter(Boolean).join(' ');
  return full || text(row.org_name);
}

export function syncedTotalsFromCounts(counts: ImportCounts): Record<string, number> {
  const out: Record<string, number> = {
    contacts: counts.donors,
    donations: counts.gifts,
  };
  if (counts.campaigns !== undefined) out.campaigns = counts.campaigns;
  if (counts.grants !== undefined) out.grants = counts.grants;
  if (counts.items !== undefined) out.items = counts.items;
  if (counts.accounts !== undefined) out.accounts = counts.accounts;
  if (counts.transactions !== undefined) out.transactions = counts.transactions;
  return out;
}

export function buildCursorCheckpoint(
  rootJobId: string,
  provider: string,
  cursor: ImportCursor,
): Record<string, unknown> {
  return {
    root_job_id: rootJobId,
    job_type: CONNECTOR_IMPORT_KIND,
    connector: provider,
    phase: cursor.phase,
    page: cursor.page,
    cursor: cursor.cursor ?? null,
    ...(cursor.boardIndex !== undefined ? { boardIndex: cursor.boardIndex } : {}),
    ...(cursor.boardId !== undefined ? { boardId: cursor.boardId } : {}),
    ...(cursor.endpointKey !== undefined ? { endpointKey: cursor.endpointKey } : {}),
    ...(cursor.endpointIndex !== undefined ? { endpointIndex: cursor.endpointIndex } : {}),
    ...(cursor.taken !== undefined ? { taken: cursor.taken } : {}),
    slice_index: cursor.sliceIndex ?? 0,
    estimated_slices: cursor.estimatedSlices ?? null,
    quarantined_count: cursor.quarantinedCount ?? 0,
    reconciled_amount: cursor.reconciledAmount ?? null,
  };
}

export function buildCanonicalReconciliationTotals(
  provider: string,
  counts: ImportCounts,
  sourceTotals: Record<string, number>,
  quarantined: ReadonlyArray<QuarantinedRecord>,
  reconciledAmount: number | null | undefined,
): Record<string, number> {
  if (Object.keys(sourceTotals).length === 0) {
    return syncedTotalsFromCounts(counts);
  }
  const byPhase = (phaseName: string) => quarantined.filter((q) => q.phase === phaseName).length;
  const out: Record<string, number> = {};
  if ('campaigns' in sourceTotals) {
    out.campaigns = (counts.campaigns ?? 0) + byPhase('campaigns');
  }
  if ('contacts' in sourceTotals) {
    const qContacts =
      provider === 'monday'
        ? Math.max(
            0,
            quarantined.length -
              (sourceTotals.grants ? Math.max(0, sourceTotals.grants - (counts.grants ?? 0)) : 0),
          )
        : byPhase('contacts') + byPhase('constituents') + byPhase('donors') + byPhase('customers');
    out.contacts = counts.donors + qContacts;
  }
  if ('opportunities' in sourceTotals) {
    out.opportunities = counts.gifts + byPhase('opportunities');
  }
  if ('donations' in sourceTotals) {
    out.donations =
      counts.gifts +
      byPhase('opportunities') +
      byPhase('transactions') +
      byPhase('donations') +
      byPhase('gifts') +
      byPhase('payment_intents');
  }
  if ('grants' in sourceTotals) {
    const qGrants = Math.max(0, sourceTotals.grants - (counts.grants ?? 0));
    out.grants = (counts.grants ?? 0) + Math.min(quarantined.length, qGrants);
  }
  if ('items' in sourceTotals) {
    const syncedItems = counts.items ?? (counts.grants ?? 0) + counts.donors;
    out.items = syncedItems + quarantined.length;
  }
  if ('accounts' in sourceTotals) {
    out.accounts = (counts.accounts ?? 0) + byPhase('accounts');
  }
  if ('transactions' in sourceTotals) {
    out.transactions =
      (counts.transactions ?? 0) +
      byPhase('transactions') +
      byPhase('purchases') +
      byPhase('bills') +
      byPhase('invoices') +
      byPhase('deposits') +
      byPhase('journal_entries') +
      byPhase('payouts');
  }
  if (
    'opportunity_amount' in sourceTotals &&
    reconciledAmount !== undefined &&
    reconciledAmount !== null
  ) {
    out.opportunity_amount = Math.round(reconciledAmount * 100) / 100;
  }
  return out;
}
