import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LoadedWalletPassCard } from './LoadedWalletPassCard';

describe('LoadedWalletPassCard', () => {
  it('renders active Apple Wallet pass CTA and triggers copy + wallet handlers', () => {
    const onCopy = vi.fn().mockResolvedValue(undefined);
    const onOpenModal = vi.fn();

    render(
      <LoadedWalletPassCard
        pass={{
          ok: true,
          serial: 'mlp_active_10',
          platform: 'apple',
          status: 'active',
          organizationName: 'San Lorenzo Family Help Center',
          holderName: 'Maria G.',
          incomeBand: 'Extremely Low Income',
          householdSize: 1,
          programs: ['Mobile Pantry'],
          goodThrough: '2027-12-31',
          opaquePassToken: 'tok_123',
          applePkpassConfigured: true,
        }}
        walletLabel="Apple Wallet"
        copied={false}
        onCopyLink={onCopy}
        onOpenWalletModal={onOpenModal}
      />,
    );

    expect(screen.getByText('1 member')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add to Apple Wallet/i }));
    expect(onOpenModal).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Copy pass link/i }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('renders expired status banner and omits QR code when pass is expired', () => {
    render(
      <LoadedWalletPassCard
        pass={{
          ok: true,
          serial: 'mlp_expired_11',
          platform: 'google',
          status: 'expired',
          organizationName: 'San Lorenzo Family Help Center',
          holderName: 'David L.',
          incomeBand: 'Low Income',
          householdSize: 3,
          programs: ['Food Recovery'],
          goodThrough: '2025-01-01',
          opaquePassToken: 'tok_456',
          applePkpassConfigured: false,
        }}
        walletLabel="Google Wallet"
        copied={true}
        onCopyLink={vi.fn()}
        onOpenWalletModal={vi.fn()}
      />,
    );

    expect(screen.getByText('PASS EXPIRED')).toBeInTheDocument();
    expect(screen.queryByText('mlp_expired_11')).not.toBeInTheDocument();
  });
});
