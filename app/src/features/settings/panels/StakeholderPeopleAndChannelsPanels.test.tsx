import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { INERT_STAKEHOLDER_PRINCIPAL } from '@contexts/StakeholderPrincipalContext';
import {
  StakeholderChannelsMcpPanel,
  StakeholderPeopleHatsPanel,
} from './StakeholderPeopleAndChannelsPanels';

describe('StakeholderPeopleAndChannelsPanels', () => {
  it('renders multi-hat memberships and MCP channel governance controls', () => {
    render(
      <>
        <StakeholderPeopleHatsPanel
          principalKind="board"
          principalCtx={INERT_STAKEHOLDER_PRINCIPAL}
        />
        <StakeholderChannelsMcpPanel
          activePanel="phil-ai"
          targetNonprofitId={null}
          philRole="funder_verified"
          slackTeamId="T123"
          mcpEnabled={true}
          onChangeSlackTeamId={vi.fn()}
          onChangeMcpEnabled={vi.fn()}
          onSave={vi.fn()}
        />
      </>,
    );

    expect(screen.getByText('Seats & Multi-Hat Memberships')).toBeInTheDocument();
    expect(screen.getByText('Phil Authority & MCP Scopes')).toBeInTheDocument();
  });
});
