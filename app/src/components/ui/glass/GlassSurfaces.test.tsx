import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { CreditCard, Landmark, Plug, TrendingUp, Zap } from 'lucide-react';

import GroupedTabNav from '@components/ui/GroupedTabNav';
import { radius } from '@styles/tokens';
import { GlassChrome, GlassOverlay, GlassPanel } from './GlassSurfaces';
import styles from './glass.module.css';

describe('Glass surfaces', () => {
  it.each([
    ['GlassPanel', GlassPanel, 'surface', styles.surface],
    ['GlassChrome', GlassChrome, 'chrome', styles.chrome],
    ['GlassOverlay', GlassOverlay, 'overlay', styles.overlay],
  ] as const)('%s renders children on its tier class', (_name, Surface, tier, tierClass) => {
    render(
      <Surface data-testid="glass-under-test">
        <span>Quiet content</span>
      </Surface>,
    );
    const surface = screen.getByTestId('glass-under-test');
    expect(surface).toHaveClass(tierClass);
    expect(surface).toHaveAttribute('data-glass-tier', tier);
    expect(screen.getByText('Quiet content')).toBeInTheDocument();
  });

  it('respects the as element and merges className', () => {
    render(
      <GlassChrome as="nav" className="extra" data-testid="glass-nav">
        nav content
      </GlassChrome>,
    );
    const nav = screen.getByTestId('glass-nav');
    expect(nav.tagName).toBe('NAV');
    expect(nav).toHaveClass(styles.chrome);
    expect(nav).toHaveClass('extra');
  });

  it('maps the radius prop to the existing tokens radius scale', () => {
    render(
      <GlassPanel radius="3xl" padding="1rem" data-testid="glass-radius">
        content
      </GlassPanel>,
    );
    const panel = screen.getByTestId('glass-radius');
    expect(panel.style.borderRadius).toBe(radius['3xl']);
    expect(panel.style.padding).toBe('1rem');
  });

  it('GlassOverlay renders its scrim layer behind content', () => {
    render(
      <GlassOverlay data-testid="glass-overlay">
        <span>overlay content</span>
      </GlassOverlay>,
    );
    const scrim = screen.getByTestId('glass-overlay-scrim');
    expect(scrim).toHaveClass(styles.scrim);
    expect(scrim).toHaveAttribute('aria-hidden');
    expect(screen.getByText('overlay content')).toBeInTheDocument();
  });
});

/**
 * GroupedTabNav consumer contract (reference migration for the glass kit).
 * Lives here instead of src/components/ui/GroupedTabNav.test.tsx because
 * structure:gate rule 1 blocks NEW files under src/components/ outside ui/.
 */
const GROUPS = [
  {
    id: 'operations',
    label: 'Operations',
    icon: Zap,
    color: '#22c55e',
    children: [
      { id: 'overview', label: 'Overview', icon: Zap, utility: 'Cash position at a glance.' },
      { id: 'income', label: 'Income', icon: TrendingUp },
    ],
  },
  {
    id: 'banking',
    label: 'Banking',
    icon: Landmark,
    color: '#22c55e',
    children: [
      { id: 'funds', label: 'Fund Balances', icon: Landmark, utility: 'Balances by fund.' },
      { id: 'integrations', label: 'Integrations', icon: Plug, utility: 'Connect sources.' },
      { id: 'spending', label: 'Spending', icon: CreditCard },
    ],
  },
];

describe('GroupedTabNav on the glass kit', () => {
  it('renders groups and children, and clicking a child fires onTabChange', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    render(<GroupedTabNav groups={GROUPS} activeTab="overview" onTabChange={onTabChange} />);
    expect(screen.getByRole('tab', { name: /Operations/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Banking/ })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Income/ }));
    expect(onTabChange).toHaveBeenCalledWith('income');
  });

  it('variant="glass" applies the chrome-tier token surface to the primary row', () => {
    render(
      <GroupedTabNav groups={GROUPS} activeTab="overview" onTabChange={vi.fn()} variant="glass" />,
    );
    const row = screen.getByTestId('grouped-tab-nav-primary-row');
    expect(row.style.background).toContain('var(--ml-glass-chrome-bg');
    expect(row.style.border).toContain('var(--ml-glass-chrome-border');
    const subRow = screen.getByTestId('grouped-tab-nav-sub-row');
    expect(subRow.style.background).toContain('var(--ml-glass-surface-bg');
  });

  it('a child with utility exposes a tooltip on focus; one without has no tooltip wrapper', async () => {
    render(<GroupedTabNav groups={GROUPS} activeTab="overview" onTabChange={vi.fn()} />);
    const withUtility = screen.getByRole('tab', { name: /Overview/ });
    withUtility.focus();
    await waitFor(() => {
      expect(screen.getByRole('tooltip')).toHaveTextContent('Cash position at a glance.');
    });
    const withoutUtility = screen.getByRole('tab', { name: /Income/ });
    expect(withoutUtility).not.toHaveAttribute('data-state');
    expect(withoutUtility).not.toHaveAttribute('aria-describedby');
  });

  it('a locked child routes through onLockedClick (tooltip does not intercept)', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    const onLockedClick = vi.fn();
    render(
      <GroupedTabNav
        groups={GROUPS}
        activeTab="integrations"
        onTabChange={onTabChange}
        locks={{ funds: 'PRO' }}
        onLockedClick={onLockedClick}
      />,
    );
    await user.click(screen.getByRole('tab', { name: /Fund Balances/ }));
    expect(onLockedClick).toHaveBeenCalledWith('PRO');
    expect(onTabChange).not.toHaveBeenCalled();
  });
});

/**
 * Sub-row reservation contract. Mirrors the Team tab shape that exposed the
 * bug: a multi-child group next to a single-child group. With a single-child
 * group active, the slot used to keep its fixed-height reservation
 * (hasAnySubTabs), leaving a phantom empty row between the tab bar and the
 * content (Team > Staffing, Donors > Today).
 */
const MIXED_GROUPS = [
  {
    id: 'conversations',
    label: 'Chats',
    icon: Zap,
    color: '#6366f1',
    children: [
      { id: 'chat', label: 'Team', icon: Zap },
      { id: 'phil', label: 'Phil', icon: TrendingUp },
    ],
  },
  {
    id: 'people',
    label: 'Staffing',
    icon: Landmark,
    color: '#6366f1',
    children: [{ id: 'directory', label: 'Staffing', icon: Landmark }],
  },
];

describe('GroupedTabNav sub-row reservation', () => {
  it('collapses the sub-row slot when the active group has a single child', () => {
    render(<GroupedTabNav groups={MIXED_GROUPS} activeTab="directory" onTabChange={vi.fn()} />);
    const slot = screen.getByTestId('grouped-tab-nav-sub-row-slot');
    expect(slot.style.minHeight).toBe('0');
    expect(slot.style.marginTop).toBe('0px');
    expect(screen.queryByTestId('grouped-tab-nav-sub-row')).not.toBeInTheDocument();
  });

  it('reserves the sub-row slot while the active group shows sub-tabs', () => {
    render(<GroupedTabNav groups={MIXED_GROUPS} activeTab="chat" onTabChange={vi.fn()} />);
    const slot = screen.getByTestId('grouped-tab-nav-sub-row-slot');
    expect(slot.style.minHeight).toBe('2.6rem');
    expect(screen.getByTestId('grouped-tab-nav-sub-row')).toBeInTheDocument();
  });
});
