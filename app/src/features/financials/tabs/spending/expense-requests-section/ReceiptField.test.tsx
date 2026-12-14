import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReceiptField } from './ReceiptField';

function fileInput(): HTMLInputElement {
  const input = screen.getByLabelText('Receipt upload');
  if (!(input instanceof HTMLInputElement)) throw new Error('Missing receipt file input');
  return input;
}

describe('ReceiptField file selection', () => {
  it.each(['{Enter}', ' '])(
    'opens the chooser with %s without submitting the form',
    async (key) => {
      const user = userEvent.setup();
      const onPick = vi.fn();
      const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(
        <form onSubmit={submit}>
          <ReceiptField receiptName="" uploadError={null} onPick={onPick} />
        </form>,
      );
      const choose = screen.getByRole('button', { name: 'Choose receipt' });
      const open = vi.spyOn(fileInput(), 'click').mockImplementation(() => undefined);
      await user.tab();
      expect(choose).toHaveFocus();
      await user.keyboard(key);
      expect(open).toHaveBeenCalledTimes(1);
      expect(onPick).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
      fireEvent(fileInput(), new Event('cancel'));
      expect(onPick).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['receipt.pdf', 'application/pdf'],
    ['receipt.png', 'image/png'],
  ])('passes the actual %s file and allows picking it again', async (name, type) => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<ReceiptField receiptName="" uploadError={null} onPick={onPick} />);
    const input = fileInput();
    expect(input).toHaveAttribute('accept', 'image/*,.pdf');
    const file = new File(['receipt'], name, { type });
    await user.upload(input, file);
    expect(onPick).toHaveBeenLastCalledWith(file);
    expect(input.value).toBe('');
    await user.upload(input, file);
    expect(onPick).toHaveBeenCalledTimes(2);
    expect(onPick).toHaveBeenLastCalledWith(file);
  });

  it('keeps the supplied filename and failure visible while allowing a retry', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const file = new File(['receipt'], 'long-expense-receipt.pdf', { type: 'application/pdf' });
    render(<ReceiptField receiptName={file.name} uploadError="Upload failed." onPick={onPick} />);
    expect(screen.getByTitle(file.name)).toHaveTextContent(file.name);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Upload failed. Your request was not submitted.',
    );
    expect(screen.getByRole('button', { name: 'Choose receipt' })).toBeEnabled();
    await user.upload(fileInput(), file);
    expect(onPick).toHaveBeenCalledExactlyOnceWith(file);
  });

  it('removes a receipt by keyboard without reopening its chooser or submitting', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const { rerender } = render(
      <form onSubmit={submit}>
        <ReceiptField receiptName="receipt.pdf" uploadError={null} onPick={onPick} />
      </form>,
    );
    const open = vi.spyOn(fileInput(), 'click').mockImplementation(() => undefined);
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Remove receipt' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onPick).toHaveBeenCalledExactlyOnceWith(null);
    expect(open).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    rerender(<ReceiptField receiptName="" uploadError={null} onPick={onPick} />);
    expect(screen.getByText('Upload photo or PDF')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove receipt' })).not.toBeInTheDocument();
  });

  it('inherits the disabled fieldset for chooser, input, and removal', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(
      <>
        <fieldset disabled>
          <ReceiptField receiptName="receipt.pdf" uploadError={null} onPick={onPick} />
        </fieldset>
        <button type="button">Next</button>
      </>,
    );
    const choose = screen.getByRole('button', { name: 'Choose receipt' });
    const remove = screen.getByRole('button', { name: 'Remove receipt' });
    const open = vi.spyOn(fileInput(), 'click').mockImplementation(() => undefined);
    expect(choose).toBeDisabled();
    expect(remove).toBeDisabled();
    expect(fileInput()).toBeDisabled();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    await user.click(choose);
    await user.click(remove);
    expect(open).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
  });
});
