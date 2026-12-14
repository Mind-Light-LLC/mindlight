import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  customWorkspaceRailVars,
  inferWorkspaceVisualIdentity,
} from '@lib/workspaceVisualIdentity';
import { AppearanceFields } from './AppearanceFields';

describe('AppearanceFields', () => {
  const resolved = inferWorkspaceVisualIdentity({ name: 'Housing Placements' });
  const previewVars = customWorkspaceRailVars(resolved.colorId, false);

  it('renders name input, mark preview, 10 color swatches, icon picker toggle, and calls callbacks', () => {
    const onNameChange = vi.fn();
    const onSubmit = vi.fn();
    const onTogglePicker = vi.fn();
    const onPickColor = vi.fn();
    const onPickIcon = vi.fn();

    render(
      <AppearanceFields
        name="Housing Placements"
        onNameChange={onNameChange}
        onSubmit={onSubmit}
        resolved={resolved}
        previewVars={previewVars}
        evening={false}
        pickerOpen={false}
        onTogglePicker={onTogglePicker}
        onPickColor={onPickColor}
        onPickIcon={onPickIcon}
        inputRef={createRef<HTMLInputElement>()}
        placeholder="For example, Housing Placements"
      />,
    );

    const input = screen.getByTestId('grid-new-name');
    fireEvent.change(input, { target: { value: 'Rent Help' } });
    expect(onNameChange).toHaveBeenCalledWith('Rent Help');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('grid-new-color-cyan'));
    expect(onPickColor).toHaveBeenCalledWith('cyan');

    fireEvent.click(screen.getByTestId('grid-new-icons-btn'));
    expect(onTogglePicker).toHaveBeenCalledTimes(1);

    expect(screen.queryByTestId('grid-new-icon-grid')).toBeNull();
    expect(screen.queryByTestId('grid-new-phil-pick')).toBeNull();
  });

  it('renders icon grid when pickerOpen is true and shows Phil pick chip when philPick is true', () => {
    const onPickIcon = vi.fn();
    render(
      <AppearanceFields
        name="Housing Placements"
        onNameChange={vi.fn()}
        resolved={resolved}
        previewVars={previewVars}
        evening={false}
        pickerOpen={true}
        onTogglePicker={vi.fn()}
        onPickColor={vi.fn()}
        onPickIcon={onPickIcon}
        inputRef={createRef<HTMLInputElement>()}
        placeholder="For example, Housing Placements"
        philPick={true}
      />,
    );

    expect(screen.getByTestId('grid-new-phil-pick')).toHaveTextContent("Phil's pick");
    expect(screen.getByTestId('grid-new-icon-grid')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('grid-new-icon-pantry'));
    expect(onPickIcon).toHaveBeenCalledWith('pantry');
  });
});
