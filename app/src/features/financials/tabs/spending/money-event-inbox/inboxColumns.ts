import type { DataListColumn } from '@components/ui/dataList';
import type { FinancialTransaction } from '@/types/financials';

/**
 * The inbox was sorted newest-first and could not be sorted any other way,
 * and "All spending" rendered every expense the org had ever recorded in one
 * unbroken column. Fifty is now the page; the header sorts (D1.4c).
 */
export const INBOX_PAGE_SIZE = 50;

/** The row's grid (MoneyEventRow reads it): what-and-when, amount, program, category, fund, actions. */
export const INBOX_ROW_GRID = '1.4fr 0.7fr 1fr 1fr 1.1fr auto';

/**
 * The header's grid. The row's first cell is what-and-when in one, so the
 * header splits that 1.4fr into Expense (0.9) and Date (0.5); the totals
 * match column for column, so the strip lines up with the rows under it.
 */
export const INBOX_HEADER_GRID = '0.9fr 0.5fr 0.7fr 1fr 1fr 1.1fr auto';

export type InboxSortKey =
  'expense' | 'date' | 'amount' | 'program' | 'category' | 'fund' | 'actions';

export const INBOX_COLUMNS: DataListColumn<FinancialTransaction, InboxSortKey>[] = [
  {
    key: 'expense',
    label: 'Expense',
    sortValue: (t) => t.description || t.vendor_name || null,
  },
  {
    key: 'date',
    label: 'Date',
    sortValue: (t) => (t.transaction_date ? new Date(t.transaction_date) : null),
    defaultDir: 'desc',
  },
  {
    key: 'amount',
    label: 'Amount',
    sortValue: (t) => Number(t.amount) || 0,
    defaultDir: 'desc',
  },
  { key: 'program', label: 'Program' },
  { key: 'category', label: 'Category', sortValue: (t) => t.category || null },
  { key: 'fund', label: 'Fund' },
  { key: 'actions', label: '' },
];
