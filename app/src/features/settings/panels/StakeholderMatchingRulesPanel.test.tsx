import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

import { StakeholderMatchingRulesPanel } from './StakeholderMatchingRulesPanel';

describe('StakeholderMatchingRulesPanel', () => {
  it('renders corporate matching rules and foundation RFP creation controls', () => {
    const { rerender } = render(
      <StakeholderMatchingRulesPanel
        principalKind="corporate"
        principalId="prin-corp-1"
        bundle={null}
        canManage={true}
        onReload={vi.fn()}
      />,
    );
    expect(screen.getByText(/Matching & Volunteer Grant Rules/i)).toBeInTheDocument();

    rerender(
      <StakeholderMatchingRulesPanel
        principalKind="foundation"
        principalId="prin-found-1"
        bundle={null}
        canManage={true}
        onReload={vi.fn()}
      />,
    );
    expect(screen.getByText(/RFP & Grant Award Rules/i)).toBeInTheDocument();
  });
});
