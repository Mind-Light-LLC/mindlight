/**
 * Phil finance_coding_queue DB port interface (Edge / Deno runtime).
 */

export interface CodingQueueTxnRow {
  id: string;
  description: string | null;
  amount: number | null;
  transactionDate: string | null;
  category: string | null;
  programId: string | null;
  matchKind: string | null;
}

export interface FinanceCodingQueuePort {
  loadUncodedExpenses(args: { nonprofitId: string; limit: number }): Promise<CodingQueueTxnRow[]>;
}

export class FinanceCodingQueuePortError extends Error {
  constructor(message = 'finance_coding_queue read failed') {
    super(message);
    this.name = 'FinanceCodingQueuePortError';
  }
}
