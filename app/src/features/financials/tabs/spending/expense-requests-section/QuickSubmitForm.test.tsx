import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DatePickerProps } from '@components/ui/DatePicker';
import type { QuickSubmitFormProps } from './helpers';
import { QuickSubmitForm } from './QuickSubmitForm';

const { uploadWorkspaceFile } = vi.hoisted(() => ({ uploadWorkspaceFile: vi.fn() }));
vi.mock('@api', () => ({ uploadWorkspaceFile }));
vi.mock('@components/ui/DatePicker', () => ({
  default: ({ value, onChange, disabled }: DatePickerProps) => (
    <input
      aria-label="Date of Expense"
      type="date"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const saved = () => vi.fn<QuickSubmitFormProps['onSubmit']>().mockResolvedValue(undefined);
const description = () => screen.getByPlaceholderText('e.g. Office supplies from Staples');
const amount = () => screen.getByPlaceholderText('0.00');
const notes = () => screen.getByPlaceholderText('Any additional context for your approver...');
const submit = () => fireEvent.click(screen.getByRole('button', { name: /submit for approval/i }));
const fill = () => {
  fireEvent.change(description(), { target: { value: 'Printer paper' } });
  fireEvent.change(amount(), { target: { value: '12.50' } });
  fireEvent.change(notes(), { target: { value: 'For tutoring' } });
  fireEvent.change(screen.getByLabelText('Date of Expense'), { target: { value: '2026-09-10' } });
  fireEvent.click(screen.getByRole('button', { name: /Supplies/ }));
};
const attach = (name = 'receipt.pdf') => {
  const file = new File(['receipt'], name, { type: 'application/pdf' });
  fireEvent.change(screen.getByLabelText('Receipt upload'), { target: { files: [file] } });
  return file;
};
const expectDraft = () => {
  expect(description()).toHaveValue('Printer paper');
  expect(amount()).toHaveValue(12.5);
  expect(notes()).toHaveValue('For tutoring');
  expect(screen.getByLabelText('Date of Expense')).toHaveValue('2026-09-10');
  expect(screen.getByRole('button', { name: /Supplies/ })).toHaveAttribute('aria-pressed', 'true');
};

beforeEach(() => {
  uploadWorkspaceFile.mockReset().mockResolvedValue({
    data: { publicUrl: 'https://mindlight.studio/receipt.pdf' },
    error: null,
  });
});

describe('QuickSubmitForm recovery', () => {
  it.each([
    [{ message: 'Storage is down.' }, 'Storage is down.'],
    [null, 'Could not attach the receipt.'],
  ])('retains the draft and explains receipt upload failure %j', async (error, message) => {
    uploadWorkspaceFile.mockResolvedValue({ data: null, error });
    const onSubmit = saved();
    render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
    fill();
    attach();
    submit();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(alert).toHaveTextContent('Your request was not submitted.');
    expect(alert).toHaveTextContent('remove it to submit without one');
    expectDraft();
    expect(screen.getByText('receipt.pdf')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('clears the receipt error when a replacement is attached', async () => {
    uploadWorkspaceFile.mockRejectedValue(new Error('Storage is down.'));
    render(<QuickSubmitForm onSubmit={saved()} nonprofitId="np-1" />);
    fill();
    attach('first.pdf');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Storage is down.');
    attach('second.pdf');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('second.pdf')).toBeInTheDocument();
  });

  it('allows a failed receipt to be removed before retrying', async () => {
    uploadWorkspaceFile.mockResolvedValue({ data: null, error: { message: 'Storage is down.' } });
    const onSubmit = saved();
    render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
    expect(screen.queryByRole('button', { name: 'Remove receipt' })).not.toBeInTheDocument();
    fill();
    attach();
    submit();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Remove receipt' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(description()).toHaveValue(''));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ receipt_url: null }));
    expect(uploadWorkspaceFile).toHaveBeenCalledTimes(1);
  });

  it('retains the draft during a pending save and prevents immediate duplicate clicks', async () => {
    const pending = deferred<void>();
    const onSubmit = saved().mockReturnValue(pending.promise);
    const onCancel = vi.fn();
    render(<QuickSubmitForm onSubmit={onSubmit} onCancel={onCancel} nonprofitId="np-1" />);
    fill();
    const button = screen.getByRole('button', { name: /submit for approval/i });
    act(() => {
      button.click();
      button.click();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expectDraft();
    expect(screen.getByRole('button', { name: /submitting/i })).toBeDisabled();
    expect(description()).toBeDisabled();
    expect(screen.getByLabelText('Receipt upload')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel expense' }));
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => pending.resolve());
    expect(description()).toHaveValue('');
    expect(amount()).toHaveValue(null);
    expect(notes()).toHaveValue('');
    expect(screen.getByRole('button', { name: /Meals & Food/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Date of Expense')).toHaveValue(
      new Date().toISOString().split('T')[0],
    );
    expect(uploadWorkspaceFile).not.toHaveBeenCalled();
  });

  it('keeps the file through upload and save, with one request for immediate double clicks', async () => {
    const upload = deferred<{ data: { publicUrl: string }; error: null }>();
    const save = deferred<void>();
    uploadWorkspaceFile.mockReturnValue(upload.promise);
    const onSubmit = saved().mockReturnValue(save.promise);
    render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
    fill();
    const file = attach();
    const button = screen.getByRole('button', { name: /submit for approval/i });
    act(() => {
      button.click();
      button.click();
    });
    expect(uploadWorkspaceFile).toHaveBeenCalledTimes(1);
    expect(uploadWorkspaceFile).toHaveBeenCalledWith(expect.objectContaining({ file }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /uploading receipt/i })).toBeDisabled();
    expectDraft();
    expect(screen.getByRole('button', { name: 'Remove receipt' })).toBeDisabled();
    await act(async () =>
      upload.resolve({ data: { publicUrl: 'https://mindlight.studio/receipt.pdf' }, error: null }),
    );
    expectDraft();
    expect(screen.getByText('receipt.pdf')).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      description: 'Printer paper',
      amount: 1250,
      category: 'supplies',
      expense_date: '2026-09-10',
      notes: 'For tutoring',
      receipt_url: 'https://mindlight.studio/receipt.pdf',
    });
    await act(async () => save.resolve());
    expect(description()).toHaveValue('');
    expect(screen.getByText('Upload photo or PDF')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove receipt' })).not.toBeInTheDocument();
  });

  it('retries a rejected save without re-entering the draft or uploading the receipt again', async () => {
    const onSubmit = saved().mockRejectedValueOnce(new Error('Connection lost.'));
    render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
    fill();
    attach();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection lost.');
    expectDraft();
    expect(screen.getByText('receipt.pdf')).toBeInTheDocument();
    expect(description()).toBeEnabled();
    submit();
    await waitFor(() => expect(description()).toHaveValue(''));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[1][0]).toEqual(onSubmit.mock.calls[0][0]);
    expect(uploadWorkspaceFile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fill();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(3));
    expect(onSubmit.mock.calls[2][0]).toMatchObject({ category: 'supplies', receipt_url: null });
  });

  it.each(['replace', 'remove'])(
    'invalidates an uploaded receipt when the user chooses to %s it',
    async (action) => {
      const onSubmit = saved().mockRejectedValueOnce(new Error('Connection lost.'));
      render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
      fill();
      attach();
      submit();
      await screen.findByRole('alert');
      if (action === 'replace') {
        uploadWorkspaceFile.mockResolvedValue({
          data: { publicUrl: 'https://mindlight.studio/replacement.pdf' },
          error: null,
        });
        attach('replacement.pdf');
      } else fireEvent.click(screen.getByRole('button', { name: 'Remove receipt' }));
      submit();
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
      expect(onSubmit.mock.calls[1][0].receipt_url).toBe(
        action === 'replace' ? 'https://mindlight.studio/replacement.pdf' : null,
      );
      expect(uploadWorkspaceFile).toHaveBeenCalledTimes(action === 'replace' ? 2 : 1);
    },
  );

  it('does not reuse an uploaded receipt for a different organization', async () => {
    const onSubmit = saved().mockRejectedValueOnce(new Error('Connection lost.'));
    const { rerender } = render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
    fill();
    attach();
    submit();
    await screen.findByRole('alert');
    rerender(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-2" />);
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(uploadWorkspaceFile).toHaveBeenCalledTimes(2);
    expect(uploadWorkspaceFile.mock.calls[1][0]).toMatchObject({ nonprofitId: 'np-2' });
  });

  it('uses a visible fallback for an unknown thrown error and unlocks retry', async () => {
    const onSubmit = saved().mockRejectedValueOnce(null);
    render(<QuickSubmitForm onSubmit={onSubmit} nonprofitId="np-1" />);
    fill();
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not confirm that your expense was saved.',
    );
    expectDraft();
    expect(screen.getByRole('button', { name: /submit for approval/i })).toBeEnabled();
  });
});
