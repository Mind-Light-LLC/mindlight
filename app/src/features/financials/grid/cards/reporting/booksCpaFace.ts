/**
 * Pure face model for the Books & CPA Ready card (`books-cpa`).
 * Evaluates the 4 mathematical balance invariants across Plaid, QuickBooks,
 * Sage Intacct, Financial Edge, and Stripe without fabricating zeros.
 */
import type { ChecklistModel, ChecklistState, StencilTone } from '@features/widgets';
import {
  evaluateBooksBalance,
  type BalanceInvariantCheck,
  type BalanceTxnInput,
  type BooksBalanceSummary,
  type FundBalanceInput,
  type TrialBalanceLineInput,
} from '../../../utils/booksBalanceEngine';
import type { FaceState, FinanceCardData } from '../../financeCardData';

export interface TrialBalanceReadState {
  status: 'idle' | 'loading' | 'error' | 'ready';
  lines: readonly TrialBalanceLineInput[];
  periodLabel: string | null;
  retry: () => void;
}

export type BooksCpaFaceInput = Pick<
  FinanceCardData,
  'readiness' | 'readFailures' | 'cash' | 'transactions' | 'funds' | 'connected'
> & {
  trialBalance: TrialBalanceReadState;
};

export type BooksCpaChecklistItem = ChecklistModel['items'][number];

export interface BooksCpaFace {
  state: FaceState;
  summary: BooksBalanceSummary | null;
  line: string;
  items: BooksCpaChecklistItem[];
}

function toChecklistState(status: BalanceInvariantCheck['status']): ChecklistState {
  if (status === 'pass') return 'done';
  if (status === 'fail' || status === 'warn') return 'due';
  return 'todo';
}

function toChecklistTone(status: BalanceInvariantCheck['status']): StencilTone {
  if (status === 'pass') return 'ok';
  if (status === 'fail') return 'danger';
  if (status === 'warn') return 'warn';
  return 'quiet';
}

function connectedProvidersList(connected: FinanceCardData['connected'] | undefined): string[] {
  const out: string[] = [];
  if (connected?.plaid) out.push('plaid');
  if (connected?.quickbooks) out.push('quickbooks');
  if (connected?.stripe) out.push('stripe');
  return out;
}

export function buildBooksCpaFace(input: BooksCpaFaceInput): BooksCpaFace {
  const ready = input.readiness?.state ?? 'loading';
  const fail = input.readFailures;
  const hasError =
    ready === 'error' ||
    input.trialBalance.status === 'error' ||
    Boolean(fail?.cash || fail?.transactions);

  if (hasError) {
    return {
      state: 'error',
      summary: null,
      line: 'Balance checks and trial balance data could not be loaded.',
      items: [],
    };
  }

  if (ready !== 'ready' || input.trialBalance.status === 'loading') {
    return {
      state: 'loading',
      summary: null,
      line: 'Verifying trial balance, bank tie-out, and CPA readiness.',
      items: [],
    };
  }

  const transactions = (input.transactions ?? []) as readonly BalanceTxnInput[];
  const funds = (input.funds ?? []) as readonly FundBalanceInput[];
  const connectedProviders = connectedProvidersList(input.connected);
  const bankCashBalance = input.cash?.cashKnown ? Number(input.cash.bankBalance ?? 0) : null;

  const hasAnySignal =
    transactions.length > 0 ||
    input.trialBalance.lines.length > 0 ||
    connectedProviders.length > 0 ||
    bankCashBalance !== null;

  if (!hasAnySignal) {
    return {
      state: 'empty',
      summary: null,
      line: 'Connect Plaid or your accounting system (QuickBooks, Sage Intacct, Financial Edge) to verify balanced books.',
      items: [],
    };
  }

  const summary = evaluateBooksBalance({
    transactions,
    trialBalanceLines: input.trialBalance.lines,
    funds,
    bankCashBalance,
    connectedProviders,
  });

  const items: BooksCpaChecklistItem[] = summary.invariants.map((inv) => ({
    id: inv.id,
    title: inv.label,
    detail: inv.detail,
    state: toChecklistState(inv.status),
    status: { label: inv.metric, tone: toChecklistTone(inv.status) },
  }));

  const line = summary.cpaReady
    ? 'All 4 balance checks pass ($0.00 variance). Ready for CPA binder export.'
    : `${summary.passingCount} of ${summary.totalChecks} balance checks passing. Review open items before closing.`;

  return { state: 'ready', summary, line, items };
}
