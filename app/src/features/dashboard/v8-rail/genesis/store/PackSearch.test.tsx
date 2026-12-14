import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PackSearch } from './PackSearch';

describe('PackSearch', () => {
  it('renders controlled searchbox, clears on Escape when non-empty, and announces count', () => {
    const onChange = vi.fn();
    const onParentKeyDown = vi.fn();
    const { rerender } = render(
      <div onKeyDown={onParentKeyDown}>
        <PackSearch value="pantry" onChange={onChange} resultCount={2} />
      </div>,
    );

    const input = screen.getByRole('searchbox', { name: 'Search workspaces' });
    expect(input).toHaveValue('pantry');
    expect(screen.getByRole('status')).toHaveTextContent('2 workspaces shown');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onChange).toHaveBeenCalledWith('');
    expect(onParentKeyDown).not.toHaveBeenCalled();

    rerender(
      <div onKeyDown={onParentKeyDown}>
        <PackSearch value="" onChange={onChange} resultCount={1} />
      </div>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('1 workspace shown');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onParentKeyDown).toHaveBeenCalledTimes(1);
  });
});
