import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PlaidLink from './PlaidLink';

const apiMocks = vi.hoisted(() => ({
  plaidCreateLinkToken: vi.fn(),
  plaidExchangeToken: vi.fn(),
}));

const plaidState = vi.hoisted(() => ({
  open: vi.fn(),
  ready: true,
  lastOnSuccess: null as ((token: string, meta: Record<string, unknown>) => Promise<void>) | null,
}));

vi.mock('@api', () => ({
  financialsApi: apiMocks,
}));

vi.mock('react-plaid-link', () => ({
  usePlaidLink: (cfg: { onSuccess: typeof plaidState.lastOnSuccess }) => {
    plaidState.lastOnSuccess = cfg.onSuccess;
    return { open: plaidState.open, ready: plaidState.ready };
  },
}));

describe('PlaidLink', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    plaidState.ready = true;
    plaidState.lastOnSuccess = null;
  });

  it('fetches a link token, opens Plaid Link, and exchanges public token on success', async () => {
    apiMocks.plaidCreateLinkToken.mockResolvedValue({
      data: { linkToken: 'link-sandbox-123' },
      error: null,
    });
    apiMocks.plaidExchangeToken.mockResolvedValue({
      data: { itemId: 'item-1' },
      error: null,
    });
    const onSuccess = vi.fn();

    render(<PlaidLink nonprofitId="org-1" onSuccess={onSuccess} onClose={vi.fn()} />);

    const connectBtn = await screen.findByRole('button', { name: /Connect Bank Account/i });
    await waitFor(() => expect(connectBtn).not.toBeDisabled());

    fireEvent.click(connectBtn);
    expect(plaidState.open).toHaveBeenCalledTimes(1);

    await plaidState.lastOnSuccess?.('public-sandbox-token', {
      institution: { institution_id: 'ins_1', name: 'Community Credit Union' },
    });

    expect(apiMocks.plaidExchangeToken).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      publicToken: 'public-sandbox-token',
      institutionId: 'ins_1',
      institutionName: 'Community Credit Union',
    });
    expect(onSuccess).toHaveBeenCalledWith({ itemId: 'item-1' });
    expect(await screen.findByText('Bank Connected!')).toBeTruthy();
  });

  it('renders an error alert when link token initialization fails', async () => {
    apiMocks.plaidCreateLinkToken.mockResolvedValue({
      data: null,
      error: new Error('Plaid credentials missing'),
    });

    render(<PlaidLink nonprofitId="org-1" onSuccess={vi.fn()} onClose={vi.fn()} />);

    expect(await screen.findByText('Plaid credentials missing')).toBeTruthy();
  });
});
