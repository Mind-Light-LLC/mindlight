import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

import {
  StakeholderAuditInvitePanel,
  StakeholderPassDisbursementsPanel,
} from './StakeholderPassAndAuditPanels';

describe('StakeholderPassAndAuditPanels', () => {
  it('evaluates MCC pass guardrails and renders audit invite panel', () => {
    render(
      <>
        <StakeholderPassDisbursementsPanel
          principalKind="beneficiary"
          principalId="prin-pass-1"
          bundle={null}
          canManage={true}
          onReload={vi.fn()}
        />
        <StakeholderAuditInvitePanel
          principalKind="foundation"
          principalId="prin-found-1"
          bundle={null}
          canManage={true}
          onReload={vi.fn()}
        />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Check MCC' }));
    expect(screen.getByText(/Authorized for grocery/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Audit Trail, Bilateral Grants & 1-Link Partner Invite/i),
    ).toBeInTheDocument();
  });
});
