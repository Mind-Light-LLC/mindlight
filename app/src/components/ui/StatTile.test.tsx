import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Wallet } from 'lucide-react';
import { StatTile, EMPTY_METRIC_LABEL } from './StatTile';
import { colors, typography } from '@styles/tokens';

/**
 * The one tile. Seven implementations existed and five of them painted an opaque
 * white ground, which is why tiles stayed white when the scene went dark.
 *
 * The load-bearing assertion is the first one: the ground comes from the glass
 * kit, whose `--ml-glass-*` vars are defined at bare `:root` AND overridden per
 * scene. `--ml-color-surface-card` has no root definition, so its consumers fall
 * back to white outside a `data-scene-native` subtree. Choosing the wrong one of
 * those two looks identical in code review.
 */

const asRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

describe('StatTile takes its ground from the theme', () => {
  it('reads the glass surface var, not a literal and not surface-card', () => {
    const { container } = render(<StatTile icon={Wallet} label="Cash on hand" value="$486,200" />);
    const bg = (container.firstElementChild as HTMLElement).style.background;
    expect(bg).toContain('--ml-glass-surface-bg');
    expect(bg).not.toContain('#fff');
    // surface-card has no :root default, so a tile using it goes white outside
    // a data-scene-native subtree. That is the trap this avoids.
    expect(bg).not.toContain('--ml-color-surface-card');
  });

  /**
   * Tightened 2026-08-04. This used to assert the default accent rendered as
   * `colors.textSecondary`, a FROZEN HEX that disappears against the evening
   * ground: the very failure mode the describe block above exists to prevent,
   * left in the one place nobody passes an accent. The contract is now the
   * muted text TOKEN, which flips with the scene.
   */
  it('needs no accent, and defaults to a themed token rather than a frozen hue', () => {
    const { container } = render(<StatTile icon={Wallet} label="Runway" value="7.4 mo" />);
    expect(container.innerHTML).toContain('--ml-color-text-muted');
    expect(container.innerHTML).not.toContain(asRgb(colors.textSecondary));
  });
});

describe('StatTile carries title, data and the linked detail', () => {
  it('renders all four lines', () => {
    const { getByText } = render(
      <StatTile
        icon={Wallet}
        label="Receivable"
        value="$663,262"
        subValue="Expected within 30 days"
        detail={<span>12 pledges</span>}
      />,
    );
    expect(getByText('Receivable')).toBeTruthy();
    expect(getByText('$663,262')).toBeTruthy();
    expect(getByText('Expected within 30 days')).toBeTruthy();
    expect(getByText('12 pledges')).toBeTruthy();
  });

  it('omits the detail and subValue slots when absent, rather than rendering empties', () => {
    const { container } = render(<StatTile icon={Wallet} label="Cash" value="$1" />);
    // label + value only, inside the header/body pair.
    expect(container.querySelectorAll('div > div').length).toBeLessThan(8);
  });
});

describe('StatTile signals attention without spending a hue on decoration', () => {
  it('recolours value and icon on alert', () => {
    const { container } = render(<StatTile icon={Wallet} label="Pending" value="$12,000" alert />);
    expect(container.innerHTML).toContain(asRgb(colors.error));
  });

  it('shows trend direction, not just a number', () => {
    const up = render(<StatTile icon={Wallet} label="Gifts" value="$1" trend={12} />);
    expect(up.container.innerHTML).toContain('12%');
    expect(up.container.innerHTML).toContain(asRgb(colors.success));

    const down = render(<StatTile icon={Wallet} label="Gifts" value="$1" trend={-8} />);
    // Sign is carried by the arrow, so the label reads 8% not -8%.
    expect(down.container.innerHTML).toContain('8%');
    expect(down.container.innerHTML).toContain(asRgb(colors.error));
  });

  it('treats trend 0 as a real value, not as absent', () => {
    const { container } = render(<StatTile icon={Wallet} label="Gifts" value="$1" trend={0} />);
    expect(container.innerHTML).toContain('0%');
  });
});

describe('StatTile tells the truth when there is no data', () => {
  /**
   * The dash holds the number's slot so a row keeps one shape whether or not the
   * figures exist; the explanation moved to the sub-line, where every other
   * explanation lives. Both must be present: a bare dash explains nothing.
   */
  it('renders a dash in the number slot and explains it on the sub-line', () => {
    const { getByText } = render(<StatTile icon={Wallet} label="Volunteer hours" value={null} />);
    expect(getByText('\u2014')).toBeTruthy();
    expect(getByText(EMPTY_METRIC_LABEL)).toBeTruthy();
  });

  it('accepts custom empty copy', () => {
    const { getByText } = render(
      <StatTile icon={Wallet} label="Grants" value={undefined} emptyLabel="Not connected yet" />,
    );
    expect(getByText('Not connected yet')).toBeTruthy();
  });

  /**
   * A falsy check would swallow a real zero and tell an org it has "no data"
   * when the truth is the measurement came back zero. Zero is an answer;
   * absence is not. The check is nullish for exactly this reason.
   */
  it('renders a real zero as zero', () => {
    const { getByText, queryByText } = render(
      <StatTile icon={Wallet} label="Open grants" value={0} />,
    );
    expect(getByText('0')).toBeTruthy();
    expect(queryByText(EMPTY_METRIC_LABEL)).toBeNull();
  });
});

describe('StatTile sizes come from the ramp, never from a literal', () => {
  it('puts label and value on token steps', () => {
    const { getByText } = render(<StatTile icon={Wallet} label="Donors" value="128" />);
    expect(getByText('Donors').style.fontSize).toBe(typography.sm);
    expect(getByText('128').style.fontSize).toBe(typography['2xl']);
  });

  it('drops the ground and shrinks the value at strip density', () => {
    const { container, getByText } = render(
      <StatTile icon={Wallet} label="Donors" value="128" density="strip" />,
    );
    const tile = container.firstElementChild as HTMLElement;
    expect(tile.style.padding).toBe('0px');
    // A strip sits in a KPI row, so it must not paint its own glass ground.
    expect(tile.style.background).toBe('');
    expect(getByText('128').style.fontSize).toBe(typography.lg);
  });
});

describe('StatTile is reachable by keyboard when it is a button', () => {
  it('is not a button when it does nothing', () => {
    const { queryByRole } = render(<StatTile icon={Wallet} label="Cash" value="$1" />);
    expect(queryByRole('button')).toBeNull();
  });

  it('gets a role, a tab stop and Enter/Space when clickable', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { getByRole } = render(
      <StatTile icon={Wallet} label="Cash" value="$1" onClick={onClick} />,
    );
    const tile = getByRole('button');
    expect(tile.getAttribute('tabIndex')).toBe('0');
    tile.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});
