import { fireEvent, render, screen } from '@testing-library/react';
import { Landmark, ShieldCheck } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { StakeholderWorkspaceRail } from './StakeholderWorkspaceRail';

describe('StakeholderWorkspaceRail', () => {
  it('renders rooms, New workspace, More items, and Memory triggers', () => {
    const onSelectIdx = vi.fn();
    const onNewWorkspace = vi.fn();
    const onOpenMemory = vi.fn();

    render(
      <StakeholderWorkspaceRail
        orgName="Oak Street · Board"
        orgLocation="Oakland, CA"
        items={[
          { id: 'overview', label: 'Board Overview', accent: '#059669', icon: Landmark },
          { id: 'audit', label: '990 & Audit', accent: '#0f766e', badge: 1, icon: ShieldCheck },
        ]}
        moreItems={[{ id: 'log', label: 'Fiduciary Log', accent: '#0f766e', icon: ShieldCheck }]}
        activeIdx={0}
        onSelectIdx={onSelectIdx}
        onNewWorkspace={onNewWorkspace}
        onOpenMemory={onOpenMemory}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /990 & Audit/i }));
    expect(onSelectIdx).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: 'New workspace' }));
    expect(onNewWorkspace).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Chats' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Memory and files' }));
    expect(onOpenMemory).toHaveBeenCalledTimes(1);
  });
});
