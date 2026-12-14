import React, { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity, CalendarClock, Mail, Send, Users } from 'lucide-react';
import GroupedTabNav from './GroupedTabNav';
import type { TabGroup } from '@components/ui/GroupedTabNavButtons';

const GROUPS: TabGroup[] = [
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
    icon: Send,
    color: '#db2777',
    children: [
      { id: 'mailers', label: 'Mailers', icon: Mail },
      { id: 'activity', label: 'Activity', icon: Activity },
    ],
  },
];

function Harness({ initial = 'directory' }: { initial?: string }) {
  const [active, setActive] = useState(initial);
  return (
    <>
      <GroupedTabNav groups={GROUPS} activeTab={active} onTabChange={setActive} />
      <output data-testid="active">{active}</output>
    </>
  );
}

describe('GroupedTabNav keyboard and roles (DR-010)', () => {
  it('exposes both rows as tablists with tab roles and a single tabbable tab per row', () => {
    render(<Harness />);
    const primary = screen.getByRole('tablist', { name: 'Sections' });
    const sub = screen.getByRole('tablist', { name: 'People sections' });
    const primaryTabs = within(primary).getAllByRole('tab');
    expect(primaryTabs).toHaveLength(2);
    expect(primaryTabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(primaryTabs[0]).toHaveAttribute('tabindex', '0');
    expect(primaryTabs[1]).toHaveAttribute('aria-selected', 'false');
    expect(primaryTabs[1]).toHaveAttribute('tabindex', '-1');
    const subTabs = within(sub).getAllByRole('tab');
    expect(subTabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });

  it('walks a row with arrow keys, wraps at the ends, and activates the tab it lands on', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const sub = screen.getByRole('tablist', { name: 'People sections' });
    within(sub)
      .getByRole('tab', { name: /Directory/ })
      .focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('active')).toHaveTextContent('segments');
    expect(within(sub).getByRole('tab', { name: /Segments/ })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByTestId('active')).toHaveTextContent('commitments');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('active')).toHaveTextContent('directory');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('active')).toHaveTextContent('commitments');
    await user.keyboard('{Home}');
    expect(screen.getByTestId('active')).toHaveTextContent('directory');
  });

  it('moves between groups on the primary row and lands on the first child', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const primary = screen.getByRole('tablist', { name: 'Sections' });
    within(primary)
      .getByRole('tab', { name: /People/ })
      .focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('active')).toHaveTextContent('mailers');
    expect(screen.getByRole('tablist', { name: 'Outreach sections' })).toBeInTheDocument();
  });
});
