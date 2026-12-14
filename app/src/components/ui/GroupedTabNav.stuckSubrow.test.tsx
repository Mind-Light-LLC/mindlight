import React, { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Heart,
  Mail,
  Send,
  Users,
  Zap,
  Activity,
  CalendarClock,
  Brain,
  CreditCard,
  DollarSign,
  Landmark,
  Scale,
  Shield,
} from 'lucide-react';

// Tabs carry role="tab" since 2026-09-02 (D1.5), so queries use that role.
import GroupedTabNav from './GroupedTabNav';
import type { TabGroup } from '@components/ui/GroupedTabNavButtons';

const DONOR_LIKE_GROUPS: TabGroup[] = [
  {
    id: 'people',
    label: 'People',
    icon: Users,
    color: '#db2777',
    children: [
      { id: 'directory', label: 'Directory', icon: Users },
      { id: 'segments', label: 'Segments', icon: Activity },
      { id: 'commitments', label: 'Commitments', icon: CalendarClock },
    ],
  },
  {
    id: 'outreach',
    label: 'Outreach',
    icon: Heart,
    color: '#db2777',
    children: [
      { id: 'mailers', label: 'Mailers', icon: Mail },
      { id: 'briefs', label: 'Donor Briefs', icon: Brain },
      { id: 'automations', label: 'Automations', icon: Zap },
      { id: 'activity', label: 'Sent & Pending', icon: Send },
    ],
  },
];

const FINANCE_PRIMARY_GROUPS: TabGroup[] = [
  {
    id: 'money',
    label: 'Revenue',
    icon: DollarSign,
    color: '#047857',
    children: [
      { id: 'income', label: 'Money In', icon: DollarSign },
      { id: 'payouts', label: 'Payouts', icon: Landmark },
    ],
  },
  {
    id: 'operations',
    label: 'Spending',
    icon: CreditCard,
    color: '#047857',
    children: [{ id: 'spending', label: 'Spending', icon: CreditCard }],
  },
  {
    id: 'accounting',
    label: 'Accounting',
    icon: Shield,
    color: '#047857',
    children: [
      { id: 'funds', label: 'Fund Balances', icon: Landmark },
      { id: 'statements', label: 'Statements', icon: Scale },
    ],
  },
];

function Harness({
  groups = DONOR_LIKE_GROUPS,
  initialTab = 'directory',
}: {
  groups?: TabGroup[];
  initialTab?: string;
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  return <GroupedTabNav groups={groups} activeTab={activeTab} onTabChange={setActiveTab} />;
}

describe('GroupedTabNav sub-row group switch', () => {
  it('replaces People pills with Outreach pills after Commitments → Outreach', async () => {
    const user = userEvent.setup();
    render(<Harness initialTab="directory" />);

    const primary = screen.getByTestId('grouped-tab-nav-primary-row');
    await user.click(within(primary).getByRole('tab', { name: 'People' }));
    let sub = screen.getByTestId('grouped-tab-nav-sub-row');
    await user.click(within(sub).getByRole('tab', { name: 'Commitments' }));

    expect(within(sub).getByRole('tab', { name: 'Directory' })).toBeInTheDocument();

    await user.click(within(primary).getByRole('tab', { name: 'Outreach' }));

    sub = screen.getByTestId('grouped-tab-nav-sub-row');
    expect(within(sub).getByRole('tab', { name: 'Mailers' })).toBeInTheDocument();
    expect(within(sub).queryByRole('tab', { name: 'Directory' })).not.toBeInTheDocument();
    expect(within(sub).getByRole('tab', { name: 'Sent & Pending' })).toBeInTheDocument();
  });

  it('switches Finance primary groups without changing their tab catalog', async () => {
    const user = userEvent.setup();

    render(<Harness groups={FINANCE_PRIMARY_GROUPS} initialTab="income" />);

    const primary = screen.getByTestId('grouped-tab-nav-primary-row');
    await user.click(within(primary).getByRole('tab', { name: 'Spending' }));
    expect(screen.getByTestId('grouped-tab-nav-sub-row-slot')).toHaveStyle({ minHeight: '0' });

    await user.click(within(primary).getByRole('tab', { name: 'Accounting' }));
    let sub = screen.getByTestId('grouped-tab-nav-sub-row');
    expect(within(sub).getByRole('tab', { name: 'Fund Balances' })).toBeInTheDocument();

    await user.click(within(primary).getByRole('tab', { name: 'Revenue' }));
    sub = screen.getByTestId('grouped-tab-nav-sub-row');
    expect(within(sub).getByRole('tab', { name: 'Money In' })).toBeInTheDocument();
  });
});
