/**
 * Spending and bills: `spending`, `bills`; gallery `recurring-expenses`, `payroll`,
 * `allocation-bases`, `requests` (cells.md, finance-cards-spending).
 * The card cell that owns this folder adds each card here, as a `FinanceCardModule`, and
 * edits nothing outside it: the registry in `../../financeCards.tsx` imports this list.
 * Up next, in the reporting folder, draws the bills face, so the bills module and its
 * face model are exported here too. A stack that draws it names `billsCard.reads`.
 */
import type { FinanceCardModule } from '../../financeCardData';
import { allocationBasesCard } from './allocationBasesCard';
import { billsCard } from './billsCard';
import { payrollCard } from './payrollCard';
import { recurringExpensesCard } from './recurringExpensesCard';
import { requestsCard } from './requestsCard';
import { spendingCard } from './spendingCard';

export { billsCard } from './billsCard';
export { buildBillsFace, type BillsFace } from './billsFace';

/** Seeded operator cards first, followed by atomic spending and payroll gallery cards. */
export const SPENDING_CARDS: readonly FinanceCardModule[] = [
  spendingCard,
  billsCard,
  recurringExpensesCard,
  payrollCard,
  allocationBasesCard,
  requestsCard,
];
