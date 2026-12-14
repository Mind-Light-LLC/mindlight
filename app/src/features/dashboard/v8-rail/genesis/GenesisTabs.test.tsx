import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GenesisTabs } from './GenesisTabs';

describe('GenesisTabs', () => {
  it('hides the tablist completely when storeEnabled is false', () => {
    const { container } = render(
      <GenesisTabs value="describe" onChange={vi.fn()} storeEnabled={false} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders role=tablist with roving tabindex and supports Arrow, Home, and End keys', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <GenesisTabs value="describe" onChange={onChange} storeEnabled={true} />,
    );

    const tablist = screen.getByRole('tablist', { name: 'How to start' });
    expect(tablist).toBeInTheDocument();

    const describeTab = screen.getByRole('tab', { name: 'Describe it' });
    const storeTab = screen.getByRole('tab', { name: 'Start from one' });
    expect(describeTab).toHaveAttribute('aria-selected', 'true');
    expect(describeTab).toHaveAttribute('tabindex', '0');
    expect(storeTab).toHaveAttribute('aria-selected', 'false');
    expect(storeTab).toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(describeTab, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('store');
    expect(document.activeElement).toBe(storeTab);

    rerender(<GenesisTabs value="store" onChange={onChange} storeEnabled={true} />);
    expect(storeTab).toHaveAttribute('aria-selected', 'true');
    expect(storeTab).toHaveAttribute('tabindex', '0');
    expect(describeTab).toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(storeTab, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('describe');
    expect(document.activeElement).toBe(describeTab);

    fireEvent.keyDown(describeTab, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('store');
    expect(document.activeElement).toBe(storeTab);

    fireEvent.keyDown(storeTab, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('describe');
    expect(document.activeElement).toBe(describeTab);
  });
});
