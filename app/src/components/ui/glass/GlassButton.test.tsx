import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

import { GlassButton } from './GlassButton';

/**
 * Contract tests for the glass action tier. These pin the behavior consumers
 * inherit rather than the pixel values, which live in theme-contract.css.
 */
describe('GlassButton', () => {
  it('renders a button by default and fires onClick', async () => {
    const onClick = vi.fn();
    render(<GlassButton onClick={onClick}>Continue</GlassButton>);

    const button = screen.getByRole('button', { name: 'Continue' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders an anchor when href is passed, so a link CTA keeps link semantics', () => {
    render(<GlassButton href="/pricing">See pricing</GlassButton>);

    const link = screen.getByRole('link', { name: 'See pricing' });
    expect(link).toHaveAttribute('href', '/pricing');
  });

  it('does not fire onClick while disabled', async () => {
    const onClick = vi.fn();
    render(
      <GlassButton onClick={onClick} disabled>
        Continue
      </GlassButton>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('defaults to the gold tone and drops it for the clear tone', () => {
    const { rerender } = render(<GlassButton data-testid="b">Go</GlassButton>);
    const goldClasses = screen.getByTestId('b').className;
    expect(goldClasses).toMatch(/gold/);

    rerender(
      <GlassButton data-testid="b" tone="clear">
        Go
      </GlassButton>,
    );
    expect(screen.getByTestId('b').className).not.toMatch(/gold/);
  });

  it('keeps a caller type override, so a submit CTA still submits its form', () => {
    render(<GlassButton type="submit">Send</GlassButton>);
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('type', 'submit');
  });

  it('the accent tone publishes the hex as the custom property the CSS derives from', () => {
    render(
      <GlassButton data-testid="b" tone="accent" accentHex="#2f7d5b">
        Phil assistant
      </GlassButton>,
    );
    const el = screen.getByTestId('b');
    expect(el.className).toMatch(/accent/);
    expect(el.className).not.toMatch(/gold/);
    expect(el.style.getPropertyValue('--ml-glass-button-accent')).toBe('#2f7d5b');
  });

  it('the accent tone without a hex still renders, falling back to neutral ink', () => {
    // Safe degradation matters: a missing accent must read as the `clear` tone,
    // never as a button with an invalid color that disappears against the glass.
    render(
      <GlassButton data-testid="b" tone="accent">
        Go
      </GlassButton>,
    );
    const el = screen.getByTestId('b');
    expect(el.className).toMatch(/accent/);
    expect(el.style.getPropertyValue('--ml-glass-button-accent')).toBe('');
  });

  it('a caller style survives alongside the accent property', () => {
    render(
      <GlassButton data-testid="b" tone="accent" accentHex="#2f7d5b" style={{ marginLeft: 'auto' }}>
        Go
      </GlassButton>,
    );
    const el = screen.getByTestId('b');
    expect(el.style.marginLeft).toBe('auto');
    expect(el.style.getPropertyValue('--ml-glass-button-accent')).toBe('#2f7d5b');
  });
});
