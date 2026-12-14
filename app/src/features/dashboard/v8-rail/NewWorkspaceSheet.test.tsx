import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NewWorkspaceSheet } from './NewWorkspaceSheet';

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));

describe('NewWorkspaceSheet', () => {
  it('focuses input, live-previews inferred icon and color, allows overrides, and submits trimmed name with appearance', () => {
    const onClose = vi.fn();
    const onCreate = vi.fn();
    render(<NewWorkspaceSheet onClose={onClose} onCreate={onCreate} />);
    const input = screen.getByTestId('grid-new-name');
    expect(document.activeElement).toBe(input);
    expect(screen.getByTestId('grid-new-create')).toBeDisabled();

    fireEvent.change(input, { target: { value: '  Food Pantry  ' } });
    const preview = screen.getByTestId('grid-new-preview-toggle');
    expect(preview).toHaveAttribute('data-icon-id', 'pantry');
    expect(preview).toHaveAttribute('data-color-id', 'emerald');
    expect(screen.getByTestId('grid-new-starters')).toHaveTextContent('Sign-ups to place');
    expect(screen.getByTestId('grid-new-starters')).toHaveTextContent('Program budgets');

    fireEvent.change(input, { target: { value: 'Grant Compliance' } });
    expect(screen.getByTestId('grid-new-starters')).toHaveTextContent('Deadlines');
    expect(screen.getByTestId('grid-new-starters')).toHaveTextContent('Funder reports');

    fireEvent.change(input, { target: { value: '  Food Pantry  ' } });

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCreate).toHaveBeenCalledWith('Food Pantry', {
      iconId: 'pantry',
      colorId: 'emerald',
    });

    // Override color and icon before creating
    fireEvent.click(screen.getByTestId('grid-new-color-donors'));
    fireEvent.click(screen.getByTestId('grid-new-icons-btn'));
    fireEvent.click(screen.getByTestId('grid-new-icon-housing'));
    fireEvent.click(screen.getByTestId('grid-new-create'));
    expect(onCreate).toHaveBeenLastCalledWith('Food Pantry', {
      iconId: 'housing',
      colorId: 'donors',
    });

    fireEvent.keyDown(screen.getByTestId('grid-new-sheet'), { key: 'Escape' });
    fireEvent.click(screen.getByTestId('grid-new-cancel'));
    fireEvent.click(screen.getByTestId('grid-new-close'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
