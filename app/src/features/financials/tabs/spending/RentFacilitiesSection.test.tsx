import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { FinanceCardDataContext, type FinanceCardData } from '../../grid/financeCardData';
import RentFacilitiesSection, { type RentFacilitiesSectionProps } from './RentFacilitiesSection';
import type {
  RecurringExpenseRecord,
  RecurringMatchTransaction,
} from './rent-facilities-section/helpers';

const api = vi.hoisted(() => ({
  listRecurringExpenses: vi.fn(),
  listVendors: vi.fn(),
  createRecurringExpense: vi.fn(),
  updateRecurringExpense: vi.fn(),
  deleteRecurringExpense: vi.fn(),
  matchTransaction: vi.fn(),
}));
vi.mock('@api/domains/financials', () => ({ financialsApi: api }));
vi.mock('@components/ui/CustomSelect', () => ({
  default: ({ children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
    <select {...rest}>{children}</select>
  ),
}));

/** The clock is pinned to 10 June 2026, so due days 10, 15 and 1 are 0, 5 and 21 days out. */
const TODAY = new Date(2026, 5, 10, 12);
const localDay = (year: number, monthIndex: number, day: number) =>
  new Date(year, monthIndex, day).toISOString().slice(0, 10);

type Expense = RecurringExpenseRecord;
type ExpenseArgs = [string, string, number, number, string, Partial<Expense>?];
/** A monthly recurring expense: id, name, amount in cents, due day, category, overrides. */
const expense = (...[id, name, amount, due_day, category, rest]: ExpenseArgs) =>
  ({ id, name, amount, due_day, category, frequency: 'monthly', ...rest }) as Expense;
const YEARLY = { frequency: 'annually' };
const RENT_NOTES = { notes: 'Provider: Landlord LLC | Quote: 3-yr lease' };
const insurance = expense('exp-insurance', 'Liability Insurance', 120000, 1, 'insurance', YEARLY);
const rent = expense('exp-rent', 'Office Rent (GL 6100)', 250000, 15, 'rent', RENT_NOTES);
const utilities = expense('exp-utilities', 'Facility Utilities', 18050, 10, 'utilities');
/** An outgoing bank charge. Its amount is in dollars, unlike an expense's cents. */
function bankCharge(id: string, vendor_name: string, amount: number, transaction_date: string) {
  return { id, vendor_name, amount, transaction_date, transaction_type: 'expense' };
}
const rentCharge = bankCharge('txn-rent', 'Landlord LLC', -2500, '2026-06-08');
const powerCharge = bankCharge('txn-paid', 'City Power', -180.5, '2026-06-09');
const paidUtilities = { ...powerCharge, matched_recurring_expense_id: 'exp-utilities' };
const link = { kind: 'recurring_expense', recurring_expense_id: 'exp-rent' };
const refused = { message: 'Not allowed.' };
const newFields = { 'Expense Name': 'Storage Unit', 'Amount per period': '1234.56' };

const RECURRING_KEYS = [['financials', 'card-grid', 'recurringExpenses'], ['financials']];
let client: QueryClient;
let invalidate: MockInstance<QueryClient['invalidateQueries']>;
const invalidatedKeys = () => invalidate.mock.calls.map(([filters]) => filters?.queryKey);

type Props = Partial<RentFacilitiesSectionProps>;
const section = (props: Props = {}) => <RentFacilitiesSection nonprofitId="np-1" {...props} />;
const withClient = (ui: React.ReactElement) => (
  <QueryClientProvider client={client}>{ui}</QueryClientProvider>
);
const renderSection = (props?: Props) => render(withClient(section(props)));
const listedOrder = () =>
  screen.getAllByRole('button', { name: /^Delete / }).map((b) => b.getAttribute('aria-label'));
/** The card row that holds an expense's name, amount, due line and actions. */
function rowFor(name: string): HTMLElement {
  const row = screen.getByRole('button', { name: `Delete ${name}` }).parentElement?.parentElement;
  if (!row) throw new Error(`No card row for ${name}`);
  return row;
}
const pageShows = (...texts: string[]) =>
  texts.forEach((text) => expect(screen.getByText(text)).toBeInTheDocument());
const rowShows = (name: string, ...texts: string[]) =>
  texts.forEach((text) => expect(within(rowFor(name)).getByText(text)).toBeInTheDocument());
function openDialog(opener: string, title: string) {
  fireEvent.click(screen.getByRole('button', { name: opener }));
  return within(screen.getByRole('dialog', { name: title }));
}
type Dialog = ReturnType<typeof openDialog>;
async function submitDialog(dialog: Dialog, fields: Record<string, string>, submit: string) {
  Object.entries(fields).forEach(([label, value]) =>
    fireEvent.change(dialog.getByLabelText(label), { target: { value } }),
  );
  fireEvent.click(dialog.getByRole('button', { name: submit }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}
const submitNewExpense = () =>
  submitDialog(openDialog('Add Expense', 'Add Recurring Expense'), newFields, 'Add Expense');

beforeEach(() => {
  resetOverlayRuntime();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
  client = new QueryClient();
  invalidate = vi.spyOn(client, 'invalidateQueries');
  Object.values(api).forEach((fn) => fn.mockReset());
  // Deliberately out of due order, so the list order proves the sort.
  api.listRecurringExpenses.mockResolvedValue({ data: [insurance, rent, utilities], error: null });
  // Only the first vendor has both an id and a name, so only it may reach the form.
  const vendors = [{ id: 'v-1', name: ' Landlord LLC ' }, { id: 'v-2', name: ' ' }, { name: 'X' }];
  api.listVendors.mockResolvedValue({ data: vendors, error: null });
  api.deleteRecurringExpense.mockResolvedValue({ error: null });
  api.matchTransaction.mockResolvedValue({ data: { id: 'txn-rent' }, error: null });
});
afterEach(() => {
  vi.useRealTimers();
  resetOverlayRuntime();
});

describe('RentFacilitiesSection list', () => {
  it('lists recurring expenses soonest due first with exact amounts and totals', async () => {
    renderSection();
    expect(screen.getByRole('status')).toHaveTextContent('Loading recurring expenses...');
    expect(await screen.findByText('Office Rent')).toBeInTheDocument();
    expect(api.listRecurringExpenses).toHaveBeenCalledWith('np-1');
    expect(api.listVendors).toHaveBeenCalledWith('np-1');
    expect(listedOrder()).toEqual([
      'Delete Facility Utilities',
      'Delete Office Rent',
      'Delete Liability Insurance',
    ]);
    rowShows('Facility Utilities', '$180.50', 'Due today');
    rowShows('Office Rent', '$2,500.00', 'Due in 5 days', 'Landlord LLC', 'GL 6100');
    rowShows('Office Rent', 'Quote: 3-yr lease');
    rowShows('Liability Insurance', '$1,200.00', 'Due in 21 days');
    // 2,500.00 + 180.50 monthly, plus 1,200.00 a year spread over 12 months.
    pageShows('$2,780.50', '3 recurring schedules', '$33,366.00');
    pageShows('Today', 'Facility Utilities · $180.50');
  });

  // The prop wins when both are given, so the first case pairs it with an empty card feed.
  it.each([
    ['its transactions prop', { transactions: [paidUtilities] }, []],
    ['the finance card data', {}, [paidUtilities]],
  ])('skips an expense paid this cycle, read from %s, as next due', async (_from, props, feed) => {
    const data = { transactions: feed } as unknown as FinanceCardData;
    const ui = withClient(section(props));
    render(<FinanceCardDataContext.Provider value={data}>{ui}</FinanceCardDataContext.Provider>);
    await screen.findByText('Office Rent');
    rowShows('Facility Utilities', 'Paid Jun 9 · $180.50');
    const utilitiesRow = within(rowFor('Facility Utilities'));
    expect(utilitiesRow.getByRole('button', { name: 'Payments (1)' })).toBeInTheDocument();
    pageShows('5 days', 'Office Rent · $2,500.00');
  });

  it('shows the empty state with zero totals and opens the add flow from it', async () => {
    api.listRecurringExpenses.mockResolvedValue({ data: [], error: null });
    renderSection();
    expect(await screen.findByText('Add Recurring Schedules')).toBeInTheDocument();
    expect(screen.getAllByText('$0.00')).toHaveLength(2);
    pageShows('0 recurring schedules', 'All paid');
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Your First Expense' }));
    expect(screen.getByRole('dialog', { name: 'Add Recurring Expense' })).toBeInTheDocument();
  });

  it('reads and writes nothing without an organization', async () => {
    renderSection({ nonprofitId: null });
    expect(await screen.findByText('Add Recurring Schedules')).toBeInTheDocument();
    await submitNewExpense();
    expect(api.listRecurringExpenses).not.toHaveBeenCalled();
    expect(api.createRecurringExpense).not.toHaveBeenCalled();
    pageShows('0 recurring schedules');
  });

  it('surfaces a failed load, lists after a retry, and never keeps stale rows', async () => {
    api.listRecurringExpenses
      .mockResolvedValueOnce({ data: null, error: { message: 'Permission denied.' } })
      .mockResolvedValueOnce({ data: null, error: { message: '' } });
    const { rerender } = renderSection();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Recurring expenses could not load');
    expect(alert).toHaveTextContent('Permission denied.');
    expect(screen.queryByText('Add Recurring Schedules')).not.toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Recurring expenses could not be loaded.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Office Rent')).toBeInTheDocument();
    expect(api.listRecurringExpenses).toHaveBeenCalledTimes(3);
    // A failed load for the next organization must not leave the previous one's rows behind.
    api.listRecurringExpenses.mockResolvedValueOnce({ data: null, error: refused });
    api.listRecurringExpenses.mockResolvedValue({ data: null, error: null });
    rerender(withClient(section({ nonprofitId: 'np-2' })));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Add Recurring Schedules')).toBeInTheDocument();
  });
});

describe('RentFacilitiesSection writes', () => {
  const created = expense('exp-new', 'Storage Unit', 123456, 1, 'rent');
  const saved = {
    frequency: 'monthly',
    category: 'rent',
    allocation_basis: null,
    status: 'active',
  };

  it('creates an expense in integer cents for the organization and lists it', async () => {
    api.createRecurringExpense.mockResolvedValue({ data: created, error: null });
    renderSection();
    await screen.findByText('Office Rent');
    const dialog = openDialog('Add Expense', 'Add Recurring Expense');
    const provider = dialog.getByLabelText<HTMLInputElement>('Provider or vendor');
    expect(Array.from(provider.list?.options ?? [], (o) => o.value)).toEqual(['Landlord LLC']);
    await submitDialog(dialog, newFields, 'Add Expense');
    const row = { ...saved, name: 'Storage Unit', amount: 123456, due_day: 1, notes: null };
    const sent = { ...row, nonprofit_id: 'np-1', next_due: localDay(2026, 6, 1) };
    expect(api.createRecurringExpense.mock.calls).toEqual([[sent]]);
    rowShows('Storage Unit', '$1,234.56');
    expect(listedOrder()).toHaveLength(4);
    pageShows('$4,015.06', '4 recurring schedules');
    expect(invalidatedKeys()).toEqual(RECURRING_KEYS);
  });

  it('saves an edited amount against the same expense and re-totals', async () => {
    // A partial server row: submitted values fill the gaps, the server wins on a clash.
    const serverRow = { id: 'exp-rent', due_day: 20 };
    api.updateRecurringExpense.mockResolvedValue({ data: serverRow, error: null });
    renderSection();
    await screen.findByText('Office Rent');
    const dialog = openDialog('Edit Office Rent', 'Edit Recurring Expense');
    expect(dialog.getByLabelText('Expense Name')).toHaveValue('Office Rent (GL 6100)');
    expect(dialog.getByLabelText('Amount per period')).toHaveValue(2500);
    await submitDialog(dialog, { 'Amount per period': '2650.25' }, 'Save Changes');
    const row = { ...saved, name: rent.name, amount: 265025, due_day: 15, ...RENT_NOTES };
    const sent = { ...row, next_due: localDay(2026, 5, 15) };
    expect(api.updateRecurringExpense.mock.calls).toEqual([['exp-rent', sent]]);
    expect(api.createRecurringExpense).not.toHaveBeenCalled();
    rowShows('Office Rent', '$2,650.25', 'Due in 10 days');
    pageShows('$2,930.75', '$35,169.00');
    expect(invalidatedKeys()).toEqual(RECURRING_KEYS);
  });

  it('deletes by id, drops the row, re-totals and refreshes the finance caches', async () => {
    renderSection();
    await screen.findByText('Office Rent');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Liability Insurance' }));
    await waitFor(() => expect(screen.queryByText('Liability Insurance')).not.toBeInTheDocument());
    expect(api.deleteRecurringExpense.mock.calls).toEqual([['exp-insurance']]);
    expect(listedOrder()).toEqual(['Delete Facility Utilities', 'Delete Office Rent']);
    pageShows('$2,680.50', '$32,166.00', '2 recurring schedules');
    expect(invalidatedKeys()).toEqual(RECURRING_KEYS);
  });

  it('changes nothing on screen or in the caches when every write is refused', async () => {
    // The create answer carries a row beside its error; the error must still win.
    api.createRecurringExpense.mockResolvedValue({ data: created, error: refused });
    api.updateRecurringExpense.mockResolvedValue({ data: null, error: refused });
    api.deleteRecurringExpense.mockResolvedValue({ error: refused });
    api.matchTransaction.mockResolvedValue({ data: null, error: refused });
    const onTransactionsChanged = vi.fn();
    renderSection({ transactions: [rentCharge], onTransactionsChanged });
    await screen.findByText('Office Rent');
    await submitNewExpense();
    const edit = openDialog('Edit Office Rent', 'Edit Recurring Expense');
    await submitDialog(edit, { 'Amount per period': '2650.25' }, 'Save Changes');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Liability Insurance' }));
    fireEvent.click(within(rowFor('Office Rent')).getByRole('button', { name: /^Record bank/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Match payment' }));
    await waitFor(() => expect(api.matchTransaction).toHaveBeenCalledTimes(1));
    await act(async () => {});
    const writes = [api.createRecurringExpense, api.updateRecurringExpense];
    [...writes, api.deleteRecurringExpense].forEach((fn) => expect(fn).toHaveBeenCalledTimes(1));
    expect(listedOrder()).toHaveLength(3);
    rowShows('Liability Insurance', '$1,200.00');
    rowShows('Office Rent', '$2,500.00', 'Due in 5 days');
    pageShows('$2,780.50', '3 recurring schedules');
    expect(screen.queryByText(/^Paid /)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Match payment' })).toBeEnabled();
    expect(onTransactionsChanged).not.toHaveBeenCalled();
    expect(invalidatedKeys()).toEqual([]);
  });

  it.each([
    ['with', true, [['financial-transactions'], ...RECURRING_KEYS]],
    ['without', false, []],
  ])('matches a bank charge and marks the cycle paid, %s a query client', async (_, on, keys) => {
    const onTransactionsChanged = vi.fn();
    const ui = section({ transactions: [rentCharge], onTransactionsChanged });
    render(on ? withClient(ui) : ui);
    await screen.findByText('Office Rent');
    const rentRow = within(rowFor('Office Rent'));
    fireEvent.click(rentRow.getByRole('button', { name: 'Record bank payment' }));
    pageShows('2026-06-08 · Landlord LLC · $2,500');
    fireEvent.click(screen.getByRole('button', { name: 'Match payment' }));
    expect(screen.getByRole('button', { name: 'Linking...' })).toBeDisabled();
    expect(await screen.findByText('Paid Jun 8 · $2,500')).toBeInTheDocument();
    expect(api.matchTransaction.mock.calls).toEqual([['txn-rent', link]]);
    expect(onTransactionsChanged).toHaveBeenCalledTimes(1);
    expect(rentRow.getByRole('button', { name: 'Payments (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Match payment|Linking)/ })).toBeNull();
    expect(invalidatedKeys()).toEqual(keys);
  });
});
