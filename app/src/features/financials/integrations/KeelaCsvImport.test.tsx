import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KeelaCsvImport } from './KeelaCsvImport';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('@api/client', () => ({ api: { invoke: mocks.invoke } }));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: mocks.success, error: mocks.error }),
}));

type ImportResult = {
  data: { metrics: { contacts: number; donations: number } } | null;
  error: Error | null;
};
const imported: ImportResult = {
  data: { metrics: { contacts: 1, donations: 2 } },
  error: null,
};

function csvFile(contents = 'Name,Email\nAlex,alex@example.test\n\n'): File {
  const file = new File([contents], 'keela.csv', { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: vi.fn().mockResolvedValue(contents) });
  return file;
}
function fileInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('Missing CSV file input');
  return input;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invoke.mockResolvedValue(imported);
});

describe('KeelaCsvImport file selection', () => {
  it.each(['{Enter}', ' '])('opens the chooser with %s from keyboard focus', async (key) => {
    const user = userEvent.setup();
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={submit}>
        <KeelaCsvImport nonprofitId="org-1" />
      </form>,
    );
    const choose = screen.getByRole('button', { name: 'Choose Keela CSV' });
    const open = vi.spyOn(fileInput(), 'click').mockImplementation(() => undefined);
    await user.tab();
    expect(choose).toHaveFocus();
    await user.keyboard(key);
    expect(open).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('keeps CSV formats and sends the existing canonical payload after selection', async () => {
    const user = userEvent.setup();
    const complete = vi.fn();
    render(<KeelaCsvImport nonprofitId="org-1" onComplete={complete} />);
    const input = fileInput();
    expect(input).toHaveAttribute('accept', '.csv,text/csv');
    await user.upload(input, csvFile());
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith('finance-orchestrator', {
      provider: 'keela',
      nonprofit_id: 'org-1',
      canonical_import: true,
      headers: ['Name', 'Email'],
      rows: [{ Name: 'Alex', Email: 'alex@example.test' }],
    });
    expect(mocks.success).toHaveBeenCalledWith('Keela import finished: 1 contacts, 2 gifts.');
    expect(mocks.error).not.toHaveBeenCalled();
    expect(input.value).toBe('');
  });

  it('disables choosing another file until the import acknowledges completion', async () => {
    const user = userEvent.setup();
    let acknowledge: ((value: ImportResult) => void) | undefined;
    mocks.invoke.mockImplementation(
      () =>
        new Promise<ImportResult>((resolve) => {
          acknowledge = resolve;
        }),
    );
    const complete = vi.fn();
    render(<KeelaCsvImport nonprofitId="org-1" onComplete={complete} />);
    const input = fileInput();
    await user.upload(input, csvFile());
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledTimes(1));
    const busy = screen.getByRole('button', { name: 'Importing…' });
    expect(busy).toBeDisabled();
    expect(input).toBeDisabled();
    expect(complete).not.toHaveBeenCalled();
    const open = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    await user.click(busy);
    expect(open).not.toHaveBeenCalled();
    await act(async () => acknowledge?.(imported));
    expect(screen.getByRole('button', { name: 'Choose Keela CSV' })).toBeEnabled();
    expect(input).toBeEnabled();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it.each(['returned', 'rejected'])(
    'allows the same file to retry a %s import failure',
    async (kind) => {
      const user = userEvent.setup();
      const failure = new Error('Import unavailable');
      if (kind === 'returned') mocks.invoke.mockResolvedValueOnce({ data: null, error: failure });
      else mocks.invoke.mockRejectedValueOnce(failure);
      const complete = vi.fn();
      render(<KeelaCsvImport nonprofitId="org-1" onComplete={complete} />);
      const input = fileInput();
      const file = csvFile();
      await user.upload(input, file);
      await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Import unavailable'));
      expect(complete).not.toHaveBeenCalled();
      expect(input.value).toBe('');
      await user.upload(input, file);
      await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
      expect(mocks.invoke).toHaveBeenCalledTimes(2);
      expect(mocks.success).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['Name,Email\n', 'Name,Email\n"unfinished'])(
    'retains the visible parse failure for invalid CSV %s',
    async (contents) => {
      const user = userEvent.setup();
      const complete = vi.fn();
      render(<KeelaCsvImport nonprofitId="org-1" onComplete={complete} />);
      await user.upload(fileInput(), csvFile(contents));
      await waitFor(() => expect(mocks.error).toHaveBeenCalledTimes(1));
      expect(mocks.invoke).not.toHaveBeenCalled();
      expect(complete).not.toHaveBeenCalled();
      expect(fileInput()).toBeEnabled();
    },
  );

  it('ignores an empty file selection', () => {
    render(<KeelaCsvImport nonprofitId="org-1" />);
    fireEvent.change(fileInput(), { target: { files: [] } });
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
  });
});
