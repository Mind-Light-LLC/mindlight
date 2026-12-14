import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '../../__testutils__/mocks';

const api = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), archive: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), partial: vi.fn() }));
vi.mock('@api', () => ({ manualFinancialAccountsApi: api }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

import AddAccountSheet, { validateDraft } from './AddAccountSheet';

const saved = {
  id: '11111111-2222-4333-8444-555555555555',
  nonprofit_id: 'org-1',
  name: 'Operating checking',
  institution_name: 'First Bank',
  account_type: 'checking',
  balance: 1250.5,
  currency: 'USD',
  plaid_account_id: null,
  is_active: true,
  as_of: '2026-09-10T00:00:00.000Z',
  created_at: '2026-09-11T20:00:00.000Z',
  updated_at: '2026-09-11T20:00:00.000Z',
};

function show(props: Partial<React.ComponentProps<typeof AddAccountSheet>> = {}) {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  render(
    <AddAccountSheet open nonprofitId="org-1" onClose={onClose} onSaved={onSaved} {...props} />,
  );
  return { onSaved, onClose };
}

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function pickDate(label: RegExp, year: string, month: string, day: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
  fireEvent.click(screen.getByRole('combobox', { name: 'Year' }));
  fireEvent.click(screen.getByRole('option', { name: year }));
  fireEvent.click(screen.getByRole('combobox', { name: 'Month' }));
  fireEvent.click(screen.getByRole('option', { name: month }));
  fireEvent.click(screen.getByRole('button', { name: day, exact: true }));
}

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  api.create.mockResolvedValue({ data: saved, error: null });
  api.update.mockResolvedValue({ data: saved, error: null });
});

describe('recording a cash account by hand', () => {
  it('sends a normalized create with a request id and leaves a receipt', async () => {
    const { onSaved, onClose } = show();
    type(/account name/i, ' Operating checking ');
    type(/institution/i, 'First Bank');
    type(/^balance$/i, '1250.50');
    pickDate(/balance as of/i, '2026', 'September', '10');
    fireEvent.click(screen.getByRole('button', { name: /record it/i }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    const input = api.create.mock.calls[0][0];
    expect(input).toMatchObject({
      nonprofitId: 'org-1',
      name: 'Operating checking',
      institutionName: 'First Bank',
      accountType: 'checking',
      balance: 1250.5,
      currency: 'USD',
      asOf: '2026-09-10',
    });
    expect(input.requestId).toMatch(/^[0-9a-f-]{36}$/i);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Cash account recorded');
  });

  it('refuses a future balance date before any request is sent', () => {
    const nextYear = String(new Date().getFullYear() + 1);
    show();
    type(/account name/i, 'Petty cash');
    type(/^balance$/i, '40');
    pickDate(/balance as of/i, nextYear, 'January', '1');
    fireEvent.click(screen.getByRole('button', { name: /record it/i }));
    expect(screen.getByText('A recorded balance cannot have a future date.')).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('shows the API sentence on failure and keeps the sheet open', async () => {
    api.create.mockResolvedValue({
      data: null,
      error: new Error('Enter the balance in whole cents.'),
    });
    const { onSaved, onClose } = show();
    type(/account name/i, 'Petty cash');
    type(/^balance$/i, '40');
    fireEvent.click(screen.getByRole('button', { name: /record it/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter the balance in whole cents.');
    expect(toast.error).toHaveBeenCalledWith('Enter the balance in whole cents.');
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('corrects an existing account against its revision', async () => {
    const { onSaved } = show({
      account: {
        id: saved.id,
        name: saved.name,
        institution_name: saved.institution_name,
        account_type: saved.account_type,
        balance: saved.balance,
        currency: saved.currency,
        as_of: saved.as_of,
        updated_at: saved.updated_at,
      },
    });
    expect((screen.getByLabelText(/^balance$/i) as HTMLInputElement).value).toBe('1250.50');
    type(/^balance$/i, '1300');
    fireEvent.click(screen.getByRole('button', { name: /save correction/i }));

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update.mock.calls[0][0]).toMatchObject({
      nonprofitId: 'org-1',
      accountId: saved.id,
      expectedUpdatedAt: saved.updated_at,
      balance: 1300,
      asOf: '2026-09-10',
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith('Cash account updated');
  });
});

describe('validateDraft', () => {
  const base = {
    name: 'Petty cash',
    institutionName: '',
    accountType: 'cash' as const,
    balance: '10',
    currency: 'USD',
    asOf: '2026-09-01',
  };
  it('accepts a whole-cent balance with an explicit currency and a past date', () => {
    expect(validateDraft(base)).toEqual({});
  });
  it('names each field it refuses', () => {
    expect(
      validateDraft({ ...base, name: ' ', balance: '1.005', currency: 'US', asOf: '' }),
    ).toEqual({
      name: 'Enter an account name.',
      balance: 'Enter the balance in whole cents.',
      currency: 'Enter an explicit three-letter currency code.',
      asOf: 'Enter the balance date.',
    });
  });
});
