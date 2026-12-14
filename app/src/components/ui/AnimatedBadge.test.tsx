import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AnimatedBadge, shouldPop } from './AnimatedBadge';

describe('shouldPop', () => {
  it('pops only on an increase', () => {
    expect(shouldPop(3, 4)).toBe(true);
    expect(shouldPop(4, 4)).toBe(false);
    expect(shouldPop(4, 3)).toBe(false);
  });
});

describe('AnimatedBadge', () => {
  it('renders the count and tracks updates', () => {
    const { rerender } = render(<AnimatedBadge count={3} data-testid="badge" />);
    expect(screen.getByTestId('badge').textContent).toBe('3');
    rerender(<AnimatedBadge count={4} data-testid="badge" />);
    expect(screen.getByTestId('badge').textContent).toBe('4');
  });

  it('keeps className and style passthrough', () => {
    render(
      <AnimatedBadge
        count={2}
        className="railBadge"
        style={{ background: 'red' }}
        data-testid="badge"
      />,
    );
    const el = screen.getByTestId('badge');
    expect(el.className).toContain('railBadge');
    expect(el.style.background).toBe('red');
  });
});
