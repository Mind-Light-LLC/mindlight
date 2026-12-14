import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExpenseRequestsSection from './ExpenseRequestsSection';

const { createExpenseRequest, listExpenseRequests, uploadWorkspaceFile } = vi.hoisted(() => ({
  createExpenseRequest: vi.fn(),
  listExpenseRequests: vi.fn(),
  uploadWorkspaceFile: vi.fn(),
}));
vi.mock('@api/domains/financials', () => ({
  financialsApi: { createExpenseRequest, listExpenseRequests },
}));
vi.mock('@api', () => ({ uploadWorkspaceFile }));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@components/ui/PromptDialog', () => ({ usePromptDialog: () => vi.fn() }));

const request = {
  id: 'request-1',
  status: 'submitted',
  description: 'Printer paper',
  amount: 1250,
  category: 'meals',
  expense_date: '2026-09-10',
  notes: null,
};
const description = () => screen.getByPlaceholderText('e.g. Office supplies from Staples');
const submit = () => fireEvent.click(screen.getByRole('button', { name: /submit for approval/i }));
async function enterDraft() {
  render(<ExpenseRequestsSection nonprofitId="np-1" />);
  fireEvent.change(await screen.findByPlaceholderText('e.g. Office supplies from Staples'), {
    target: { value: 'Printer paper' },
  });
  fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '12.50' } });
}

beforeEach(() => {
  listExpenseRequests.mockReset().mockResolvedValue({ data: [], error: null });
  createExpenseRequest.mockReset().mockResolvedValue({ data: request, error: null });
  uploadWorkspaceFile.mockReset().mockResolvedValue({
    data: { publicUrl: 'https://mindlight.studio/receipt.pdf' },
    error: null,
  });
});

describe('ExpenseRequestsSection save acknowledgement', () => {
  it.each([
    [
      'returned failure',
      { data: null, error: { message: 'Save was refused.' } },
      'Save was refused.',
    ],
    [
      'empty acknowledgement',
      { data: null, error: null },
      'Could not confirm that your expense was saved.',
    ],
    [
      'empty saved object',
      { data: {}, error: null },
      'Could not confirm that your expense was saved.',
    ],
  ])('retains the draft after %s and allows retry', async (_name, response, message) => {
    createExpenseRequest.mockResolvedValueOnce(response);
    await enterDraft();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(description()).toHaveValue('Printer paper');
    expect(screen.getByPlaceholderText('0.00')).toHaveValue(12.5);
    expect(screen.queryByText('Printer paper')).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(description()).toHaveValue(''));
    expect(screen.getByText('Printer paper')).toBeInTheDocument();
    expect(createExpenseRequest).toHaveBeenCalledTimes(2);
    expect(createExpenseRequest.mock.calls[1][0]).toEqual(createExpenseRequest.mock.calls[0][0]);
    expect(createExpenseRequest.mock.calls[1][0]).toMatchObject({
      nonprofit_id: 'np-1',
      submitted_by: 'user-1',
    });
  });

  it('surfaces a thrown API failure and retries with the existing receipt', async () => {
    createExpenseRequest.mockRejectedValueOnce(new Error('Network connection failed.'));
    await enterDraft();
    fireEvent.change(screen.getByLabelText('Receipt upload'), {
      target: { files: [new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' })] },
    });
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Network connection failed.');
    expect(description()).toHaveValue('Printer paper');
    expect(screen.getByText('receipt.pdf')).toBeInTheDocument();
    submit();
    await waitFor(() => expect(description()).toHaveValue(''));
    expect(createExpenseRequest).toHaveBeenCalledTimes(2);
    expect(uploadWorkspaceFile).toHaveBeenCalledTimes(1);
    expect(createExpenseRequest.mock.calls[1][0].receipt_url).toBe(
      'https://mindlight.studio/receipt.pdf',
    );
    expect(screen.getByText('Printer paper')).toBeInTheDocument();
  });

  it('adds history and resets only after a pending save returns a saved record', async () => {
    let acknowledge!: (value: { data: typeof request; error: null }) => void;
    createExpenseRequest.mockReturnValue(
      new Promise((resolve) => {
        acknowledge = resolve;
      }),
    );
    await enterDraft();
    submit();
    expect(description()).toHaveValue('Printer paper');
    expect(screen.queryByText('Printer paper')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submitting/i })).toBeDisabled();
    await act(async () => acknowledge({ data: request, error: null }));
    expect(description()).toHaveValue('');
    expect(screen.getByText('Printer paper')).toBeInTheDocument();
    expect(createExpenseRequest).toHaveBeenCalledTimes(1);
  });
});
