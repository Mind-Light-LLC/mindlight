import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { INERT_STAKEHOLDER_PRINCIPAL } from '@contexts/StakeholderPrincipalContext';

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));
vi.mock('@contexts/StakeholderPrincipalContext', async () => ({
  ...(await vi.importActual<typeof import('@contexts/StakeholderPrincipalContext')>(
    '@contexts/StakeholderPrincipalContext',
  )),
  useStakeholderPrincipal: () => INERT_STAKEHOLDER_PRINCIPAL,
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

import { StakeholderSettingsPanels } from './StakeholderSettingsPanels';

describe('StakeholderSettingsPanels', () => {
  it('renders stakeholder profile settings in preview mode without active principal id', () => {
    render(
      <StakeholderSettingsPanels
        activePanel="organization-profile"
        principalKind="foundation"
        canManage={true}
      />,
    );
    expect(screen.getByText(/Foundation Charter/i)).toBeInTheDocument();
  });
});
