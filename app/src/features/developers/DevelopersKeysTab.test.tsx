import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DevelopersKeysTab } from './DevelopersKeysTab';
import { keyFixture, mocks, resetMocks } from './__tests__/developersTestKit';

vi.mock('@api', () => ({
  developerApi: {
    listApiKeys: (...args: unknown[]) => mocks.listApiKeys(...args),
    createApiKey: (...args: unknown[]) => mocks.createApiKey(...args),
    rotateApiKey: (...args: unknown[]) => mocks.rotateApiKey(...args),
    revokeApiKey: (...args: unknown[]) => mocks.revokeApiKey(...args),
  },
}));

vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => mocks.confirm,
}));

describe('DevelopersKeysTab', () => {
  beforeEach(() => {
    resetMocks();
  });

  it('loads and displays API keys and validates empty key name on create', async () => {
    mocks.listApiKeys.mockResolvedValue({ data: [keyFixture], error: null });
    render(<DevelopersKeysTab nonprofitId="org-1" canManage />);

    expect(await screen.findByText('Reporting')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name the key before creating it.');
  });

  it('shows error state when listing keys fails', async () => {
    mocks.listApiKeys.mockResolvedValue({ data: null, error: new Error('Keys failed') });
    render(<DevelopersKeysTab nonprofitId="org-1" canManage={false} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Keys failed');
  });
});
