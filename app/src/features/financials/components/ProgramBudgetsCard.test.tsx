import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ProgramBudgetsCard from './ProgramBudgetsCard';

const listBudgets = vi.fn();
const listProgramBudgetVsActual = vi.fn();
const listBudgetLineItems = vi.fn();
const createBudget = vi.fn();
const createBudgetLineItem = vi.fn();
const updateBudgetLineItem = vi.fn();
const deleteBudgetLineItem = vi.fn();
const programsList = vi.fn();

vi.mock('@api', () => ({
  financialsApi: {
    listBudgets: (...a: unknown[]) => listBudgets(...a),
    listProgramBudgetVsActual: (...a: unknown[]) => listProgramBudgetVsActual(...a),
    listBudgetLineItems: (...a: unknown[]) => listBudgetLineItems(...a),
    createBudget: (...a: unknown[]) => createBudget(...a),
    createBudgetLineItem: (...a: unknown[]) => createBudgetLineItem(...a),
    updateBudgetLineItem: (...a: unknown[]) => updateBudgetLineItem(...a),
    deleteBudgetLineItem: (...a: unknown[]) => deleteBudgetLineItem(...a),
  },
  programsApi: { list: (...a: unknown[]) => programsList(...a) },
}));

/** programsApi.list returns the api.invoke envelope: { data: { programs: [] } }. */
const programsEnvelope = (programs: Array<{ id: string; name: string }>) => ({
  data: { programs },
  error: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  programsList.mockResolvedValue(
    programsEnvelope([
      { id: 'p1', name: 'After School' },
      { id: 'p2', name: 'Food Pantry' },
    ]),
  );
  listBudgets.mockResolvedValue({ data: [{ id: 'b1' }], error: null });
  listProgramBudgetVsActual.mockResolvedValue({
    data: [{ program_id: 'p1', planned: 10000, actual: 4000 }],
    error: null,
  });
  listBudgetLineItems.mockResolvedValue({
    data: [{ id: 'li1', program_id: 'p1' }],
    error: null,
  });
});

describe('ProgramBudgetsCard', () => {
  it('shows every program, including one with nothing planned', async () => {
    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    expect(await screen.findByText('After School')).toBeInTheDocument();
    expect(screen.getByText('Food Pantry')).toBeInTheDocument();
    expect(screen.getByText(/\$4,000 spent · \$6,000 left/)).toBeInTheDocument();
    expect(screen.getByText(/\$0 spent · nothing planned yet/)).toBeInTheDocument();
  });

  it('reports an overspend as over, not as a negative remainder', async () => {
    listProgramBudgetVsActual.mockResolvedValue({
      data: [{ program_id: 'p1', planned: 1000, actual: 2500 }],
      error: null,
    });
    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    expect(await screen.findByText(/\$2,500 spent · \$1,500 over/)).toBeInTheDocument();
  });

  // The silent-empty defect this whole slice exists to avoid.
  it('says a read failed instead of rendering an empty plan', async () => {
    listProgramBudgetVsActual.mockResolvedValue({ data: null, error: new Error('boom') });
    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/read failure, not an empty plan/i);
    expect(screen.queryByText('After School')).not.toBeInTheDocument();
  });

  it('states honestly when the org has no programs to plan against', async () => {
    programsList.mockResolvedValue(programsEnvelope([]));
    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    expect(await screen.findByText(/No programs yet/i)).toBeInTheDocument();
  });

  it('updates an existing line item when a planned amount is edited', async () => {
    updateBudgetLineItem.mockResolvedValue({ data: {}, error: null });
    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    const input = await screen.findByLabelText('Planned amount for After School');
    fireEvent.change(input, { target: { value: '12000' } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(updateBudgetLineItem).toHaveBeenCalledWith('li1', { planned_amount: 12000 }),
    );
  });

  it('creates the active budget on the first plan an org ever enters', async () => {
    listBudgets.mockResolvedValue({ data: [], error: null });
    listProgramBudgetVsActual.mockResolvedValue({ data: [], error: null });
    createBudget.mockResolvedValue({ data: { id: 'new-budget' }, error: null });
    createBudgetLineItem.mockResolvedValue({ data: {}, error: null });

    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    const input = await screen.findByLabelText('Planned amount for Food Pantry');
    fireEvent.change(input, { target: { value: '5000' } });
    fireEvent.blur(input);

    await waitFor(() => expect(createBudget).toHaveBeenCalled());
    expect(createBudget.mock.calls[0][0]).toMatchObject({
      nonprofit_id: 'np-1',
      status: 'active',
    });
    await waitFor(() =>
      expect(createBudgetLineItem).toHaveBeenCalledWith({
        nonprofit_id: 'np-1',
        budget_id: 'new-budget',
        program_id: 'p2',
        planned_amount: 5000,
      }),
    );
  });

  it('clears a plan when the field is emptied', async () => {
    deleteBudgetLineItem.mockResolvedValue({ data: {}, error: null });
    render(<ProgramBudgetsCard nonprofitId="np-1" />);
    const input = await screen.findByLabelText('Planned amount for After School');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    await waitFor(() => expect(deleteBudgetLineItem).toHaveBeenCalledWith('li1'));
  });
});
