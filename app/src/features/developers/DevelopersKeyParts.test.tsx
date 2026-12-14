import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { KeyTable, SecretReveal } from './DevelopersKeyParts';
import { keyFixture } from './__tests__/developersTestKit';

describe('DevelopersKeyParts', () => {
  it('reveals, copies, and dismisses a newly minted secret', async () => {
    const onDismiss = vi.fn();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    render(
      <SecretReveal
        secret="example-token-placeholder"
        title="New key"
        detail="Old key revoked."
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('developer-api-secret')).toHaveTextContent(
      'example-token-placeholder',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'I saved it' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders key rows and triggers rotate and revoke callbacks when manageable', () => {
    const onRotate = vi.fn();
    const onRevoke = vi.fn();
    render(
      <KeyTable
        keys={[keyFixture]}
        canManage
        busy={false}
        onRotate={onRotate}
        onRevoke={onRevoke}
      />,
    );
    expect(screen.getByText('Reporting')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rotate Reporting' }));
    fireEvent.click(screen.getByRole('button', { name: 'Revoke Reporting' }));
    expect(onRotate).toHaveBeenCalledWith(keyFixture);
    expect(onRevoke).toHaveBeenCalledWith(keyFixture);
  });
});
