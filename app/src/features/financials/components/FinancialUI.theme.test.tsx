import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { CreditCard } from 'lucide-react';
import { StatCard, Surface } from './FinancialUI';
import { colors } from '@styles/tokens';

/**
 * The bug: SURFACE_TONES.default was a hardcoded '#ffffff', so every finance
 * tile built on Surface stayed a white card when the scene went dark. Month
 * Spend, Pending Bills and Program Ratio read as pasted-on rectangles at night.
 *
 * These assert the tile takes its ground from the theme rather than a literal,
 * and that it no longer needs a per-tile hue.
 */

describe('Surface takes its ground from the theme', () => {
  it('never inlines a literal white background', () => {
    const { container } = render(<Surface>content</Surface>);
    const el = container.firstElementChild as HTMLElement;
    const bg = el.style.background || el.style.backgroundColor;
    // jsdom keeps the var() reference verbatim, which is exactly what we want
    // to see: the value is resolved by the theme at paint, not baked in here.
    expect(bg).toContain('--ml-glass-surface-bg');
    expect(bg).not.toBe('#ffffff');
    expect(bg).not.toBe('rgb(255, 255, 255)');
  });

  it('carries a hairline border, because a shadow vanishes on a dark ground', () => {
    const { container } = render(<Surface>content</Surface>);
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.border).toContain('--ml-color-border-subtle');
  });

  it('leaves the translucent tones alone, since they compose over any ground', () => {
    const { container } = render(<Surface tone="alert">content</Surface>);
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.background).toContain('rgba(220, 38, 38');
  });
});

/** React serialises an inline colour to rgb(), so compare in that space. */
const asRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

describe('StatCard needs no per-tile hue', () => {
  it('renders without a color prop', () => {
    // Passing a different hue per tile made Month Spend blue, Pending Bills red
    // and Program Ratio green, which encoded nothing and spent the meaning red
    // should carry.
    const { getByText } = render(
      <StatCard label="Cash on hand" value="$486,200" icon={CreditCard} />,
    );
    expect(getByText('Cash on hand')).toBeTruthy();
    expect(getByText('$486,200')).toBeTruthy();
  });

  it('defaults the icon to the workspace accent', () => {
    const { container } = render(<StatCard label="Runway" value="7.4 mo" icon={CreditCard} />);
    expect(container.innerHTML).toContain(asRgb(colors.financialManagementAccent));
  });

  it('still honours an explicit hue when one is genuinely wanted', () => {
    const { container } = render(
      <StatCard label="Burn rate" value="$65,000" icon={CreditCard} color={colors.error} />,
    );
    expect(container.innerHTML).toContain(asRgb(colors.error));
  });

  it('renders the linked detail slot, which is the tile’s third line', () => {
    const { getByText } = render(
      <StatCard
        label="Receivable"
        value="$663,262"
        icon={CreditCard}
        explain={<span>12 pledges</span>}
      />,
    );
    expect(getByText('12 pledges')).toBeTruthy();
  });
});
