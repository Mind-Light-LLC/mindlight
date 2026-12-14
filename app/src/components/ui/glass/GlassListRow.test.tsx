import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

import { GlassListRow } from './GlassListRow';
import styles from './glassListRow.module.css';

describe('GlassListRow', () => {
  it('renders title, subtitle, and right-aligned value as a static div by default', () => {
    render(
      <GlassListRow
        title="Youth Arts Program"
        subtitle="12 participants"
        value="$4,200"
        data-testid="row"
      />,
    );
    const row = screen.getByTestId('row');
    expect(row.tagName).toBe('DIV');
    expect(row).not.toHaveAttribute('role');
    expect(screen.getByText('Youth Arts Program')).toBeInTheDocument();
    expect(screen.getByText('12 participants')).toBeInTheDocument();
    expect(screen.getByText('$4,200')).toHaveClass(styles.value);
  });

  it('renders a button with a default chevron and hover-lift class when clickable', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<GlassListRow title="Clickable" onClick={onClick} data-testid="row" />);
    const row = screen.getByTestId('row');
    expect(row.tagName).toBe('BUTTON');
    expect(row).toHaveClass(styles.clickable);
    expect(row.querySelector(`.${styles.chevron}`)).not.toBeNull();
    await user.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not render a chevron on a static row', () => {
    render(<GlassListRow title="Static" data-testid="row" />);
    const row = screen.getByTestId('row');
    expect(row).not.toHaveClass(styles.clickable);
    expect(row.querySelector(`.${styles.chevron}`)).toBeNull();
  });

  it('custom trailing overrides the default chevron', () => {
    render(
      <GlassListRow
        title="Custom"
        onClick={() => {}}
        trailing={<span data-testid="custom-trailing">menu</span>}
        data-testid="row"
      />,
    );
    expect(screen.getByTestId('custom-trailing')).toBeInTheDocument();
    expect(screen.getByTestId('row').querySelector(`.${styles.chevron}`)).toBeNull();
  });

  it('marks a selected button row with aria-pressed and the selected class', () => {
    render(<GlassListRow title="Selected" onClick={() => {}} selected data-testid="row" />);
    const row = screen.getByTestId('row');
    expect(row).toHaveAttribute('aria-pressed', 'true');
    expect(row).toHaveClass(styles.selected);
  });

  it('a clickable div gets button role, tab stop, and keyboard activation', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<GlassListRow as="div" title="Div row" onClick={onClick} data-testid="row" />);
    const row = screen.getByTestId('row');
    expect(row).toHaveAttribute('role', 'button');
    expect(row).toHaveAttribute('tabindex', '0');
    row.focus();
    await user.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders as li inside lists', () => {
    render(
      <ul>
        <GlassListRow as="li" title="List item" data-testid="row" />
      </ul>,
    );
    expect(screen.getByTestId('row').tagName).toBe('LI');
  });
});
