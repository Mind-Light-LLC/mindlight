/**
 * The six walks one full sync makes, and what its sync run records about them.
 * Moved out of `QuickBooksAdapter.fullSync`, which keeps the walking (each walk
 * needs the adapter's token) and everything it stores; this needs neither.
 */
import {
  quickBooksWalkWarnings,
  type QuickBooksEndpoint,
  type QuickBooksWalkResult,
} from './queryWalk.ts';

/** The five transaction documents, walked in parallel after the accounts walk. */
export const QB_TRANSACTION_ENDPOINTS = [
  'purchases',
  'bills',
  'invoices',
  'deposits',
  'journal_entries',
] as const satisfies readonly QuickBooksEndpoint[];

/** One full sync's walks: accounts first, then the five transaction documents. */
export interface FullSyncWalks {
  accounts: QuickBooksWalkResult;
  purchases: QuickBooksWalkResult;
  bills: QuickBooksWalkResult;
  invoices: QuickBooksWalkResult;
  deposits: QuickBooksWalkResult;
  journals: QuickBooksWalkResult;
}

/**
 * The five transaction lists the rows are built from, every truncation or retry
 * as a sync-run warning, and how many records each walk returned.
 */
export function summarizeWalks(input: FullSyncWalks) {
  const { accounts, purchases, bills, invoices, deposits, journals } = input;
  const consolidated = {
    purchases: purchases.records,
    bills: bills.records,
    invoices: invoices.records,
    deposits: deposits.records,
    journals: journals.records,
  };

  // Truncation and retries reach the sync run rather than the console. Until
  // this cell, a QuickBooks sync had no way to say it was incomplete,
  // because it had no way to know: it made one request per entity and kept
  // whatever came back.
  const walks: Array<[string, typeof accounts]> = [
    ['accounts', accounts],
    ['purchases', purchases],
    ['bills', bills],
    ['invoices', invoices],
    ['deposits', deposits],
    ['journal entries', journals],
  ];
  const warnings = walks.flatMap(([label, w]) => quickBooksWalkWarnings(label, w));

  const sourceTotals = {
    accounts: accounts.records.length,
    purchases: purchases.records.length,
    bills: bills.records.length,
    invoices: invoices.records.length,
    deposits: deposits.records.length,
    journal_entries: journals.records.length,
  };

  return { consolidated, warnings, sourceTotals };
}
