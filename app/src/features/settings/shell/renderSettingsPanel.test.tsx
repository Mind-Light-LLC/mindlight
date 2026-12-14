import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    nonprofitId: null,
    isPro: false,
    isVerified: false,
    isOrgFlagEnabled: () => false,
  }),
}));

vi.mock('../panels/StakeholderSettingsPanels', () => ({
  StakeholderSettingsPanels: ({
    activePanel,
    principalKind,
  }: {
    activePanel: string;
    principalKind: string;
  }) => <div data-testid="stakeholder-panel-stub">{`${principalKind}:${activePanel}`}</div>,
}));

import type { BillingViewProps } from '../billing';
import type { OrganizationIdentityPanelProps } from '../organization';
import { SettingsPanelContent } from './renderSettingsPanel';

describe('renderSettingsPanel', () => {
  it('routes non-nonprofit principals to StakeholderSettingsPanels', async () => {
    const billingPropsCheck: Partial<BillingViewProps> = {};
    const orgPropsCheck: Partial<OrganizationIdentityPanelProps> = {};
    expect(billingPropsCheck).toBeDefined();
    expect(orgPropsCheck).toBeDefined();

    render(
      <SettingsPanelContent
        activePanel="billing"
        principalKind="corporate"
        canManage={true}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByTestId('stakeholder-panel-stub')).toHaveTextContent(
      'corporate:billing',
    );
  });
});
