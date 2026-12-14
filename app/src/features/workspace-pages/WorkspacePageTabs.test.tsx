import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspacePageTabs } from './WorkspacePageTabs';

describe('WorkspacePageTabs', () => {
  it('keeps Overview keyboard reachable when a saved page was removed', () => {
    const onSelect = vi.fn();
    render(
      <WorkspacePageTabs
        workspaceLabel="Grants"
        accent="#4d7254"
        pages={[{ id: 'awards', title: 'Award reporting', pinned: true }]}
        selectedPageId="removed"
        panelId="grant-panel"
        onSelect={onSelect}
        onCreate={vi.fn()}
      />,
    );
    const overview = screen.getByRole('tab', { name: 'Overview' });
    expect(overview.tabIndex).toBe(0);
    overview.focus();
    fireEvent.keyDown(screen.getByRole('tablist', { name: 'Grants pages' }), { key: 'End' });
    expect(onSelect).toHaveBeenCalledWith('awards');
    expect(document.activeElement).toBe(
      screen.getByRole('tab', { name: 'Award reporting, pinned' }),
    );
  });
});
