import { useMemo } from 'react';
import { useDonations } from '@hooks/useDonations';
import { usePlaidAccounts } from '@hooks/usePlaidAccounts';
import { useFinancialData } from '../../../hooks/useFinancialData';
import { useFinancialAccounts } from '../../../hooks/useFinancialAccounts';
import { buildCashPosition } from '../../../utils/cashAccountsModel';
import type { BoardPackDonation, BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import type { BoardPackageInputs } from './boardPackageGaps';

/**
 * The board package's inputs, read through the SAME hooks and cash model the
 * Finance workspace uses (useFinancialsLogic -> ReportingTab -> BoardPackageCard),
 * so a package prepared from a Phil card is built from exactly what the Studio
 * door would have handed the preparer. The query cache is shared, so a person
 * who has Finance open pays for no second read.
 *
 * A failed read is `error`, never an empty input: an unread bank balance must
 * not be shown as "no balance", and an unread ledger must not be shown as a
 * month with no transactions.
 */
export type BoardPackageInputState =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; inputs: BoardPackageInputs };

export function useBoardPackageInputs(
  nonprofitId: string | null | undefined,
): BoardPackageInputState {
  const id = nonprofitId ?? undefined;
  const txns = useFinancialData(id);
  const gifts = useDonations(id);
  const manual = useFinancialAccounts(id);
  const plaid = usePlaidAccounts(id);

  return useMemo<BoardPackageInputState>(() => {
    if (txns.error || gifts.error || manual.error || plaid.error) {
      return {
        state: 'error',
        message:
          'The transactions, gifts or bank accounts could not be read. Reload and try again before preparing the package.',
      };
    }
    const loading =
      txns.status !== 'success' || gifts.status !== 'success' || manual.loading || plaid.loading;
    if (loading) return { state: 'loading' };
    const cash = buildCashPosition(manual.accounts ?? [], plaid.accounts ?? []);
    return {
      state: 'ready',
      inputs: {
        transactions: (txns.transactions ?? []) as readonly BoardPackTxn[],
        donations: (gifts.donations ?? []) as readonly BoardPackDonation[],
        cash: {
          balance: cash.known ? cash.total : null,
          asOf: cash.asOf ?? null,
          currency: cash.currency ?? null,
        },
        cashIssue: cash.issue,
      },
    };
  }, [txns, gifts, manual, plaid]);
}
