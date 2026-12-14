import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PayrollSection from './PayrollSection';
import type { PayrollAllocationRow } from './payrollPeriodModel';

const { listPayrollAllocations, listPayrollPrograms, replacePayrollPeriodSplits } = vi.hoisted(
  () => ({
    listPayrollAllocations: vi.fn(),
    listPayrollPrograms: vi.fn(),
    replacePayrollPeriodSplits: vi.fn(),
  }),
);
vi.mock('@api/domains/financials', () => ({
  financialsApi: { listPayrollAllocations, listPayrollPrograms, replacePayrollPeriodSplits },
}));

const BRANDY = 'Muniz, Brandy (Emp #862 - Executive Director)';
const year = { period_start: '2026-01-01', period_end: '2026-12-31', employee_ref: BRANDY };

const programRow = { ...year, function_type: 'program' };
const brandyRows: PayrollAllocationRow[] = [
  { ...programRow, id: 'r1', program_id: 'p1', allocation_pct: 60, gross_amount: 60241.2 },
  { ...programRow, id: 'r2', program_id: 'p2', allocation_pct: 20, gross_amount: 20080.4 },
  { ...year, id: 'r3', function_type: 'management', allocation_pct: 10, gross_amount: 10040.2 },
  { ...year, id: 'r4', function_type: 'fundraising', allocation_pct: 10, gross_amount: 10040.2 },
];

const october = { period_start: '2026-10-01', period_end: '2026-10-15' };
const octoberRows: PayrollAllocationRow[] = [
  { ...october, id: 'm1', function_type: 'management', allocation_pct: 80, gross_amount: 4000 },
];

const programs = [
  { id: 'p1', name: 'FSC College Corner' },
  { id: 'p2', name: 'FSC Intensive Services' },
  { id: 'p3', name: '   ' },
];

function renderSection(nonprofitId: string | null = 'np-1') {
  const queryClient = new QueryClient();
  const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PayrollSection nonprofitId={nonprofitId} />
    </QueryClientProvider>,
  );
  return { ...view, invalidateQueries };
}

// The reload after a save swaps in the loading block, which unmounts the editor for a moment.
// A bare "no dialog" check passes during that swap, so wait for the list and the closed editor.
const listBackWithEditorClosed = () =>
  waitFor(() => {
    expect(screen.getByText('$100,402')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

beforeEach(() => {
  listPayrollAllocations
    .mockReset()
    .mockResolvedValue({ data: [...octoberRows, ...brandyRows], error: null });
  listPayrollPrograms.mockReset().mockResolvedValue({ data: programs, error: null });
  replacePayrollPeriodSplits.mockReset().mockResolvedValue({ data: null, error: null });
});

describe('PayrollSection', () => {
  it('lists each payroll period with its exact gross figure, newest first', async () => {
    renderSection();

    expect(screen.getByRole('status')).toHaveTextContent('Loading payroll...');
    expect(await screen.findByText('Brandy Muniz')).toBeInTheDocument();
    expect(listPayrollAllocations).toHaveBeenCalledWith('np-1');
    expect(listPayrollPrograms).toHaveBeenCalledWith('np-1');

    expect(screen.getByText('Staff payroll and allocations')).toBeInTheDocument();
    expect(screen.getByText('Executive Director')).toBeInTheDocument();
    expect(screen.getByText('$100,402')).toBeInTheDocument();
    expect(screen.getByText('FSC College Corner')).toBeInTheDocument();
    expect(screen.getByText('FSC Intensive Services')).toBeInTheDocument();
    expect(screen.getByText('+ Admin / Fundraising')).toBeInTheDocument();

    expect(screen.getByText('2026-10-01 to 2026-10-15')).toBeInTheDocument();
    expect(screen.getByText('$4,000')).toBeInTheDocument();
    expect(screen.getByText('80% · incomplete')).toBeInTheDocument();

    const editButtons = screen.getAllByRole('button', { name: /^Edit / });
    expect(editButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Edit payroll period',
      'Edit Brandy Muniz',
    ]);
    expect(screen.queryByText('Allocate payroll by staff or period')).toBeNull();
  });

  it('paints the loading status first, never the empty state', () => {
    const firstPaint = renderToString(<PayrollSection nonprofitId="np-1" />);
    expect(firstPaint).toContain('Loading payroll...');
    expect(firstPaint).not.toContain('Add your first period');
  });

  it('shows the empty state and opens a blank period editor from it', async () => {
    listPayrollAllocations.mockResolvedValue({ data: [], error: null });
    renderSection();

    expect(await screen.findByText('Allocate payroll by staff or period')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Add your first period/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Add payroll period' });
    expect(within(dialog).getByText('100.0% / 100%')).toBeInTheDocument();
    expect(within(dialog).getByPlaceholderText('e.g. All staff')).toHaveValue('');
    expect(within(dialog).getByRole('spinbutton', { name: /Gross payroll/ })).toHaveValue(null);
  });

  it('treats non-array payloads as no periods and no programs', async () => {
    listPayrollAllocations.mockResolvedValue({ data: null, error: null });
    listPayrollPrograms.mockResolvedValue({ data: null, error: null });
    renderSection();

    expect(await screen.findByText('Allocate payroll by staff or period')).toBeInTheDocument();
  });

  it('renders nothing and reads nothing without an organization', async () => {
    const { container } = renderSection(null);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(listPayrollAllocations).not.toHaveBeenCalled();
    expect(listPayrollPrograms).not.toHaveBeenCalled();
  });

  it('shows the load failure and recovers when the user retries', async () => {
    listPayrollAllocations.mockResolvedValueOnce({
      data: null,
      error: { message: 'Allocations are unavailable.' },
    });
    renderSection();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Payroll could not load');
    expect(alert).toHaveTextContent('Allocations are unavailable.');
    expect(screen.queryByText('$100,402')).toBeNull();

    fireEvent.click(within(alert).getByRole('button'));

    expect(await screen.findByText('$100,402')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(listPayrollAllocations).toHaveBeenCalledTimes(2);
  });

  it('falls back to generic copy when only the programs read fails', async () => {
    listPayrollPrograms.mockResolvedValue({ data: null, error: { message: 'Programs down' } });
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Payroll periods could not be loaded.',
    );
    expect(screen.queryByText('$100,402')).toBeNull();
  });

  it('saves an edited period, reloads the list, and invalidates the payroll card', async () => {
    const { invalidateQueries } = renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Brandy Muniz' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit payroll period' });
    expect(within(dialog).getByPlaceholderText('e.g. All staff')).toHaveValue(BRANDY);
    expect(within(dialog).getByText('100.0% / 100%')).toBeInTheDocument();

    // Only named programs are offered: the blank-named p3 is dropped, names are trimmed.
    const programSelect = within(dialog).getAllByRole('combobox')[1];
    expect(programSelect).toHaveTextContent('FSC College Corner');
    fireEvent.click(programSelect);
    expect(
      within(dialog)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Select program', 'FSC College Corner', 'FSC Intensive Services']);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save period' }));

    await waitFor(() => expect(replacePayrollPeriodSplits).toHaveBeenCalledTimes(1));
    const base = { employee_ref: BRANDY, basis: 'manual', source_system: 'mindlight' };
    const program = { ...base, function_type: 'program' };
    const orgWide = { ...base, program_id: null };
    expect(replacePayrollPeriodSplits).toHaveBeenCalledWith(
      'np-1',
      '2026-01-01',
      '2026-12-31',
      [
        { ...program, program_id: 'p1', allocation_pct: 60, gross_amount: 60241.2 },
        { ...program, program_id: 'p2', allocation_pct: 20, gross_amount: 20080.4 },
        { ...orgWide, function_type: 'management', allocation_pct: 10, gross_amount: 10040.2 },
        { ...orgWide, function_type: 'fundraising', allocation_pct: 10, gross_amount: 10040.2 },
      ],
      BRANDY,
    );

    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['financials', 'card-grid', 'payrollAllocations'],
      }),
    );
    expect(listPayrollAllocations).toHaveBeenCalledTimes(2);
    await listBackWithEditorClosed();
  });

  it('sends a blank employee as null so a period total is not tied to a person', async () => {
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Brandy Muniz' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit payroll period' });

    fireEvent.change(within(dialog).getByPlaceholderText('e.g. All staff'), {
      target: { value: '   ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save period' }));

    await waitFor(() => expect(replacePayrollPeriodSplits).toHaveBeenCalledTimes(1));
    expect(replacePayrollPeriodSplits).toHaveBeenCalledWith(
      'np-1',
      '2026-01-01',
      '2026-12-31',
      [60241.2, 20080.4, 10040.2, 10040.2].map((gross_amount) =>
        expect.objectContaining({ employee_ref: null, gross_amount }),
      ),
      null,
    );
  });

  it('opens a blank editor from the header button after a period was edited', async () => {
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Brandy Muniz' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit payroll period' });
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /Add staff or period/ }));

    const blank = await screen.findByRole('dialog', { name: 'Add payroll period' });
    expect(within(blank).getByPlaceholderText('e.g. All staff')).toHaveValue('');
    expect(within(blank).getByRole('spinbutton', { name: /Gross payroll/ })).toHaveValue(null);
  });

  it('still saves and reloads when no query client is mounted', async () => {
    render(<PayrollSection nonprofitId="np-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Brandy Muniz' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit payroll period' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save period' }));

    await waitFor(() => expect(listPayrollAllocations).toHaveBeenCalledTimes(2));
    await listBackWithEditorClosed();
    expect(replacePayrollPeriodSplits).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Period is locked.', 'Period is locked.'],
    ['', 'Save failed'],
  ])(
    'keeps the editor open with the reason when the save is refused (%j)',
    async (message, shown) => {
      replacePayrollPeriodSplits.mockResolvedValue({ data: null, error: { message } });
      const { invalidateQueries } = renderSection();
      fireEvent.click(await screen.findByRole('button', { name: 'Edit Brandy Muniz' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit payroll period' });

      fireEvent.click(within(dialog).getByRole('button', { name: 'Save period' }));

      expect(await within(dialog).findByText(shown)).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Edit payroll period' })).toBeInTheDocument();
      expect(listPayrollAllocations).toHaveBeenCalledTimes(1);
      expect(invalidateQueries).not.toHaveBeenCalled();
    },
  );

  it('blocks an incomplete split in the editor before anything reaches the API', async () => {
    listPayrollAllocations.mockResolvedValue({ data: octoberRows, error: null });
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit payroll period' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit payroll period' });
    expect(within(dialog).getByText('80.0% / 100%')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save period' }));

    expect(
      await within(dialog).findByText('Allocation percentages must sum to 100%.'),
    ).toBeInTheDocument();
    expect(replacePayrollPeriodSplits).not.toHaveBeenCalled();
  });
});
