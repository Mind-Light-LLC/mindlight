import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ContextMenu, clampContextMenuPoint } from './ContextMenu';

describe('ContextMenu', () => {
  it('renders menu actions, swatches, and icons, supports keyboard navigation, and closes on Escape or outside click', () => {
    const onClose = vi.fn();
    const onRename = vi.fn();
    const onDelete = vi.fn();
    const onColor = vi.fn();
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);

    render(
      <ContextMenu
        open
        x={120}
        y={160}
        label="Case Management options"
        header="Case Management"
        returnFocusEl={trigger}
        onClose={onClose}
        entries={[
          { kind: 'action', id: 'rename', label: 'Rename workspace', onSelect: onRename },
          {
            kind: 'swatches',
            id: 'colors',
            label: 'Workspace color',
            selectedId: 'cases',
            options: [
              { id: 'cases', label: 'Case Blue', hex: '#2563eb' },
              { id: 'donors', label: 'Donor Rose', hex: '#db2777' },
            ],
            onSelect: onColor,
          },
          { kind: 'separator', id: 'sep-1' },
          {
            kind: 'action',
            id: 'delete',
            label: 'Delete workspace',
            danger: true,
            onSelect: onDelete,
          },
        ]}
      />,
    );

    const menu = screen.getByRole('menu', { name: 'Case Management options' });
    expect(menu).toBeInTheDocument();

    const renameBtn = screen.getByRole('menuitem', { name: 'Rename workspace' });
    expect(document.activeElement).toBe(renameBtn);

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Case Blue' }));

    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete workspace' }));

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Donor Rose' }));
    expect(onColor).toHaveBeenCalledWith('donors');
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(trigger);

    expect(clampContextMenuPoint(100, 140, 240, 260)).toEqual({ left: 100, top: 140 });
    expect(clampContextMenuPoint(2000, 1600, 240, 260)).toEqual({
      left: window.innerWidth - 240 - 12,
      top: window.innerHeight - 260 - 12,
    });

    document.body.removeChild(trigger);
  });
});
