/**
 * Phil transaction_match DB port interface (Edge / Deno runtime).
 */

import type { TransactionMatchWritePayload } from './transactionMatch.io.ts';

export interface MatchGateRow {
  id: string;
  nonprofitId: string;
  description: string | null;
  amount: number | null;
  matchKind: string | null;
}

export interface TransactionMatchWriteResult {
  matched: boolean;
  transactionId: string;
}

export interface TransactionMatchPort {
  loadTransaction(nonprofitId: string, transactionId: string): Promise<MatchGateRow | null>;
  matchTransaction(payload: TransactionMatchWritePayload): Promise<TransactionMatchWriteResult>;
}

export class TransactionMatchPortError extends Error {
  constructor(message = 'transaction_match failed') {
    super(message);
    this.name = 'TransactionMatchPortError';
  }
}
