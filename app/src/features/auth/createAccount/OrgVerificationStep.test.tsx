import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const provisionPrincipalMock = vi.hoisted(() => vi.fn());
const provisionEinMock = vi.hoisted(() => vi.fn());

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { email: 'priya@bayresilience.org', user_metadata: { full_name: 'Priya Nair' } },
  }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ fetchProfile: vi.fn().mockResolvedValue(null) }),
}));

vi.mock('@contexts/StakeholderPrincipalContext', () => ({
  useStakeholderPrincipal: () => ({ refreshMemberships: vi.fn().mockResolvedValue(undefined) }),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    provisionRoleDoorPrincipal: (...args: unknown[]) => provisionPrincipalMock(...args),
    adminApi: {
      ...actual.adminApi,
      createAccountProvisionFromEin: (...args: unknown[]) => provisionEinMock(...args),
    },
  };
});

import OrgVerificationStep from './OrgVerificationStep';

describe('OrgVerificationStep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('toggles between organization verification form and registry search panel, and uppercases state input', () => {
    const onBack = vi.fn();
    render(
      <OrgVerificationStep
        door="nonprofit"
        userId="user-1"
        onOpenWorkspace={vi.fn()}
        onBack={onBack}
      />,
    );

    expect(screen.getByTestId('nonprofit-verification-step')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'ca' } });
    expect(screen.getByLabelText('State')).toHaveValue('CA');

    fireEvent.change(screen.getByLabelText('ZIP'), { target: { value: '94538' } });
    expect(screen.getByLabelText('ZIP')).toHaveValue('94538');

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('org-search-toggle-btn'));
    expect(screen.getByTestId('nonprofit-ein-claim-step')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('nonprofit-continue-ein-claim-btn'));
    expect(screen.getByTestId('nonprofit-verification-step')).toBeInTheDocument();
  });

  it('submits foundation verification details including invite token and position selection', async () => {
    const onOpenWorkspace = vi.fn();
    provisionPrincipalMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    render(
      <OrgVerificationStep
        door="foundation"
        userId="user-fnd-1"
        onOpenWorkspace={onOpenWorkspace}
      />,
    );

    fireEvent.change(screen.getByLabelText('Foundation or grantmaking fund'), {
      target: { value: 'Bay Resilience Fund' },
    });
    fireEvent.change(screen.getByLabelText('EIN (Tax ID)'), { target: { value: '94-8821044' } });
    fireEvent.change(screen.getByLabelText('Street address'), {
      target: { value: '500 California St' },
    });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'San Francisco' } });
    fireEvent.change(screen.getByLabelText('Partner invite token (optional)'), {
      target: { value: 'inv_fnd_99' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Grants Manager' }));
    fireEvent.click(screen.getByTestId('verify-org-confirm-checkbox'));
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionPrincipalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'foundation',
          userId: 'user-fnd-1',
          displayName: 'Bay Resilience Fund',
          inviteToken: 'inv_fnd_99',
          ein: '94-8821044',
          title: 'Grants Manager',
        }),
      );
    });
    expect(onOpenWorkspace).toHaveBeenCalledWith(
      expect.objectContaining({
        door: 'foundation',
        organizationName: 'Bay Resilience Fund',
        position: 'Grants Manager',
        destination: '/dashboard',
      }),
    );
  });
});
