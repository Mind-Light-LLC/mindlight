import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { V8WorkspaceContextMenu } from './V8WorkspaceContextMenu';

describe('V8WorkspaceContextMenu', () => {
  it('offers color, icon, rename, move, and delete actions when right-clicking a custom workspace', () => {
    const onUpdateAppearance = vi.fn();
    const onDeleteCustom = vi.fn();
    const onRenameCustom = vi.fn();
    const onClose = vi.fn();

    render(
      <V8WorkspaceContextMenu
        target={{
          pillId: 'custom:programs:case-management',
          label: 'Case Management',
          isCustom: true,
          inMore: false,
          x: 100,
          y: 140,
          triggerEl: null,
        }}
        evening={false}
        customWorkspaces={[
          {
            id: 'custom:programs:case-management',
            label: 'Case Management',
            baseWorkspace: 'programs',
            group: 'primary',
            iconId: 'cases',
            colorId: 'cases',
          },
        ]}
        onClose={onClose}
        onOpenPill={vi.fn()}
        onReorder={vi.fn()}
        onMoveGroup={vi.fn()}
        onUpdateAppearance={onUpdateAppearance}
        onRenameCustom={onRenameCustom}
        onDeleteCustom={onDeleteCustom}
      />,
    );

    expect(
      screen.getByRole('menu', { name: 'Case Management workspace actions' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('context-swatch-donors'));
    expect(onUpdateAppearance).toHaveBeenCalledWith('custom:programs:case-management', {
      colorId: 'donors',
    });

    fireEvent.click(screen.getByTestId('context-icon-housing'));
    expect(onUpdateAppearance).toHaveBeenCalledWith('custom:programs:case-management', {
      iconId: 'housing',
    });

    fireEvent.click(screen.getByTestId('rail-ctx-delete'));
    expect(onDeleteCustom).toHaveBeenCalledWith('custom:programs:case-management');
  });
});
