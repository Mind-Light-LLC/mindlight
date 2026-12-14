import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PrincipalMembership } from '@api/domains/stakeholderPrincipals';
import ExistingWorkspacesHub from './ExistingWorkspacesHub';

const makeMembership = (overrides: Partial<PrincipalMembership> = {}): PrincipalMembership =>
  ({
    id: 'mem-1',
    principalId: 'prin-1',
    userId: 'user-1',
    roleTier: 'owner',
    isDefault: true,
    principal: {
      id: 'prin-1',
      principalKind: 'nonprofit',
      displayName: 'Narika Community Support',
      linkedNonprofitId: 'np-narika',
    },
    ...overrides,
  }) as PrincipalMembership;

describe('ExistingWorkspacesHub', () => {
  it('renders existing memberships, opens a workspace, and toggles new workspace setup label', async () => {
    const onOpenMembership = vi.fn().mockResolvedValue(undefined);
    const onToggleNewWorkspaceForm = vi.fn();

    const { rerender } = render(
      <ExistingWorkspacesHub
        signedInEmail="elena@narika.org"
        memberships={[
          makeMembership(),
          makeMembership({
            id: 'mem-2',
            roleTier: 'member',
            isDefault: false,
            principal: {
              id: 'prin-2',
              principalKind: 'board',
              displayName: '',
              linkedNonprofitId: null,
            } as PrincipalMembership['principal'],
          }),
        ]}
        selectedRoleLabel="Foundation"
        showingNewWorkspaceForm={false}
        onToggleNewWorkspaceForm={onToggleNewWorkspaceForm}
        onOpenMembership={onOpenMembership}
      />,
    );

    expect(screen.getByText(/Signed in as elena@narika.org/i)).toBeInTheDocument();
    expect(screen.getByText('Narika Community Support')).toBeInTheDocument();
    expect(screen.getByText('Nonprofit · Owner')).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.getByText('Board member workspace')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-add-workspace-btn')).toHaveTextContent(
      'Connect a new Foundation workspace',
    );

    fireEvent.click(screen.getByTestId('toggle-add-workspace-btn'));
    expect(onToggleNewWorkspaceForm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('open-membership-mem-1'));
    await waitFor(() => {
      expect(onOpenMembership).toHaveBeenCalledWith('mem-1');
    });

    rerender(
      <ExistingWorkspacesHub
        signedInEmail={null}
        memberships={[makeMembership()]}
        selectedRoleLabel={null}
        showingNewWorkspaceForm
        onToggleNewWorkspaceForm={onToggleNewWorkspaceForm}
        onOpenMembership={onOpenMembership}
      />,
    );
    expect(screen.getByTestId('toggle-add-workspace-btn')).toHaveTextContent(
      'Hide new workspace setup',
    );
  });

  it('surfaces an error banner and recovers button state when opening a membership fails', async () => {
    const onOpenMembership = vi.fn().mockRejectedValueOnce(new Error('Workspace switch failed'));

    render(
      <ExistingWorkspacesHub
        signedInEmail="elena@narika.org"
        memberships={[makeMembership()]}
        showingNewWorkspaceForm={false}
        onToggleNewWorkspaceForm={vi.fn()}
        onOpenMembership={onOpenMembership}
      />,
    );

    fireEvent.click(screen.getByTestId('open-membership-mem-1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Workspace switch failed');
    expect(screen.getByTestId('open-membership-mem-1')).not.toBeDisabled();
  });
});
