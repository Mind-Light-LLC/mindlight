import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@api', () => ({
  listDonorAutomationRules: vi.fn().mockResolvedValue({ data: [], error: null }),
  recordDonorAutomationEvaluation: vi.fn(),
  createDonorAutomationRule: vi.fn(),
  setDonorAutomationRuleActive: vi.fn(),
  deleteDonorAutomationRule: vi.fn(),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: 'profile-1' } }),
}));
vi.mock('@features/phil', () => ({ DASHBOARD_TAB_ACCENTS: { donors: '#db2777' } }));

import AutomationsView from './AutomationsView';
import { AutomationBuilder } from './AutomationBuilder';

describe('AutomationsView', () => {
  it('renders starter rules and What ran this week when no rules are stored', async () => {
    expect(AutomationBuilder).toBeDefined();
    render(<AutomationsView nonprofitId="np-1" donations={[]} />);
    expect(await screen.findByText('WHAT PHIL DOES WITHOUT ASKING')).toBeInTheDocument();
    expect(screen.getByText('WHAT RAN THIS WEEK')).toBeInTheDocument();
    expect(
      screen.getByRole('switch', {
        name: 'Draft a thank-you for first-time donors within 30 days',
      }),
    ).toHaveAttribute('aria-checked', 'false');
  });
});
