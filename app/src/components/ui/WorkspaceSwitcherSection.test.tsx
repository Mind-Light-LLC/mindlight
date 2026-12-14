import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@/i18n';
import WorkspaceSwitcherSection from './WorkspaceSwitcherSection';

const twoWorkspaces = [
  { nonprofitId: 'np-stars', name: 'Stars', role: 'admin' },
  { nonprofitId: 'np-peoples', name: 'All Peoples', role: 'admin' },
];

describe('WorkspaceSwitcherSection', () => {
  it('renders nothing for a single-workspace identity', () => {
    const { container } = render(
      <WorkspaceSwitcherSection
        workspaces={[twoWorkspaces[0]]}
        activeNonprofitId="np-stars"
        onSelect={() => {}}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('lists both workspaces and marks the active one', () => {
    render(
      <WorkspaceSwitcherSection
        workspaces={twoWorkspaces}
        activeNonprofitId="np-stars"
        onSelect={() => {}}
      />,
    );

    expect(screen.getByText('Stars')).toBeTruthy();
    expect(screen.getByText('All Peoples')).toBeTruthy();
    expect(screen.getByRole('button', { current: true }).textContent).toContain('Stars');
  });

  it('switches to the other workspace on click, and no-ops on the active one', () => {
    const onSelect = vi.fn();
    render(
      <WorkspaceSwitcherSection
        workspaces={twoWorkspaces}
        activeNonprofitId="np-stars"
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByText('All Peoples'));
    expect(onSelect).toHaveBeenCalledWith('np-peoples');

    fireEvent.click(screen.getByText('Stars'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('falls back to a generic label when a name is missing', () => {
    render(
      <WorkspaceSwitcherSection
        workspaces={[twoWorkspaces[0], { nonprofitId: 'np-x', name: null, role: null }]}
        activeNonprofitId="np-stars"
        onSelect={() => {}}
      />,
    );
    expect(screen.getByText('Your organization')).toBeTruthy();
  });
});
