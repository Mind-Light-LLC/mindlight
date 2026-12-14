import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppleWalletPassCard, InlineWalletAttachment } from './AppleWalletPassCard';
import { getPositionPersona } from './positionPersonasData';

describe('AppleWalletPassCard', () => {
  it('renders inline attachment and full Apple Wallet sheet with Done handler', () => {
    const wallet = getPositionPersona('beneficiaries').wallet;
    const onOpen = vi.fn();
    const onDone = vi.fn();

    render(
      <>
        <InlineWalletAttachment wallet={wallet} onOpen={onOpen} />
        <AppleWalletPassCard wallet={wallet} onDone={onDone} />
      </>,
    );

    fireEvent.click(screen.getByTestId('inline-wallet-pass'));
    expect(onOpen).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId('iphone-wallet-view')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
