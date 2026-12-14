/**
 * QuickBooks Change Data Capture: the one request incremental sync sends, and
 * what its response hands on. Moved out of `QuickBooksAdapter`
 * (`incrementalSync` and `indexCdcResponse`); none of it needs adapter state.
 */
import { quickBooksWalkWarnings } from './queryWalk.ts';

/**
 * CDC returns, per entity type, the rows whose MetaData.LastUpdatedTime is
 * newer than `changedSince`. One round trip covers every entity we ingest.
 * Payment is deliberately absent: a customer Payment settles an Invoice we
 * already record as income, so ingesting both double-counts revenue.
 */
export function qbCdcUrl(baseUrl: string, realmId: string, since: string): string {
  const entities = ['Account', 'Purchase', 'Bill', 'Invoice', 'Deposit', 'JournalEntry'];
  return (
    `${baseUrl}/v3/company/${realmId}/cdc?entities=${entities.join(',')}` +
    `&changedSince=${encodeURIComponent(since)}`
  );
}

/** The part of a CDC response body `indexCdcResponse` reads. */
interface CdcResponse {
  CDCResponse?: Array<{ QueryResponse?: Array<Record<string, unknown>> }>;
}

/**
 * Flatten a QuickBooks CDC response into a map of entity name -> rows. The CDC
 * payload is `{ CDCResponse: [ { QueryResponse: [ { Account: [...], Bill: [...] } ] } ] }`.
 */
export function indexCdcResponse(cdc: unknown): Record<string, unknown[]> {
  const byEntity: Record<string, unknown[]> = {};
  const responses = (cdc as CdcResponse | null | undefined)?.CDCResponse?.[0]?.QueryResponse || [];
  for (const qr of responses) {
    for (const [key, value] of Object.entries(qr)) {
      if (Array.isArray(value)) {
        byEntity[key] = (byEntity[key] || []).concat(value);
      }
    }
  }
  return byEntity;
}

/**
 * The five transaction lists the rows are built from, and the read's retries
 * as a sync-run warning, so a retried CDC read never reports as clean.
 */
export function summarizeCdc(byEntity: Record<string, unknown[]>, retries: string[]) {
  const consolidated = {
    purchases: byEntity.Purchase || [],
    bills: byEntity.Bill || [],
    invoices: byEntity.Invoice || [],
    deposits: byEntity.Deposit || [],
    journals: byEntity.JournalEntry || [],
  };

  const warnings = quickBooksWalkWarnings('change data capture', {
    truncated: false,
    pages: 1,
    retries,
  });

  return { consolidated, warnings };
}
