/**
 * The shared dropdown had 62 consumers and zero tests, which is how a hover
 * handler that erased its own option text survived in every scene arm. These
 * pin the behaviours that were broken, not the styling.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CustomSelect from './CustomSelect';
import {
  SELECT_ACCENT,
  SELECT_ACCENT_INK,
  SELECT_CHEVRON_INSET,
  SELECT_SKIN,
  optionStyle,
  triggerStyle,
} from './selectSkin';

const OPTIONS = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' },
  { value: 'c', label: 'Cherry', disabled: true },
  { value: 'd', label: 'Date' },
];

function renderSelect(props: Partial<React.ComponentProps<typeof CustomSelect>> = {}) {
  const onChange = vi.fn();
  render(<CustomSelect aria-label="Fruit" options={OPTIONS} onChange={onChange} {...props} />);
  return { onChange, trigger: screen.getByRole('combobox', { name: 'Fruit' }) };
}

describe('CustomSelect', () => {
  it('exposes combobox semantics and reflects the open state', async () => {
    const user = userEvent.setup();
    const { trigger } = renderSelect();

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('opens from the keyboard and selects with Enter', async () => {
    const user = userEvent.setup();
    const { onChange, trigger } = renderSelect({ value: 'a' });

    trigger.focus();
    await user.keyboard('{ArrowDown}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    // Opens highlighting the current value ('a'), so one ArrowDown lands on 'b'.
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith({ target: { value: 'b', name: undefined } });
  });

  it('skips disabled options when arrowing', async () => {
    const user = userEvent.setup();
    const { onChange, trigger } = renderSelect({ value: 'b' });

    trigger.focus();
    // Open, then step past the disabled 'Cherry' onto 'Date'.
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith({ target: { value: 'd', name: undefined } });
  });

  it('closes on Escape without selecting', async () => {
    const user = userEvent.setup();
    const { onChange, trigger } = renderSelect({ value: 'a' });

    await user.click(trigger);
    await user.keyboard('{ArrowDown}{Escape}');

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('jumps to an option by typeahead', async () => {
    const user = userEvent.setup();
    const { onChange, trigger } = renderSelect({ value: 'a' });

    await user.click(trigger);
    await user.keyboard('dat{Enter}');
    expect(onChange).toHaveBeenCalledWith({ target: { value: 'd', name: undefined } });
  });

  it('marks the selected option and leaves the rest unselected', async () => {
    const user = userEvent.setup();
    const { trigger } = renderSelect({ value: 'b' });

    await user.click(trigger);
    const listbox = screen.getByRole('listbox');
    const selected = within(listbox).getAllByRole('option', { selected: true });
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveTextContent('Banana');
  });

  it('reads <option> children as options, for the native call shape', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <CustomSelect aria-label="Fruit" value="a" onChange={onChange}>
        <option value="a">Apple</option>
        <option value="z">Zucchini</option>
      </CustomSelect>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    await user.click(screen.getByRole('option', { name: 'Zucchini' }));
    expect(onChange).toHaveBeenCalledWith({ target: { value: 'z', name: undefined } });
  });

  it('carries `name` on the change payload for shared form handlers', async () => {
    const user = userEvent.setup();
    const { onChange, trigger } = renderSelect({ name: 'fruit', value: 'a' });

    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: 'Date' }));
    expect(onChange).toHaveBeenCalledWith({ target: { value: 'd', name: 'fruit' } });
  });

  it('does not forward an option click to a wrapping label’s control', async () => {
    // Several callers wrap a field in a <label> (the milestone form wraps the
    // DatePicker, whose month/year pickers are this component). Clicking
    // NON-interactive content inside a label forwards the click to the label's
    // control, so an option rendered as a div re-clicked the outer control and
    // closed the surface the menu was sitting in. Interactive content is exempt.
    const user = userEvent.setup();
    const onChange = vi.fn();
    const outerClicks = vi.fn();

    render(
      <label>
        Wrapped
        <button type="button" onClick={outerClicks}>
          outer control
        </button>
        <CustomSelect aria-label="Fruit" value="a" options={OPTIONS} onChange={onChange} />
      </label>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    outerClicks.mockClear();
    await user.click(screen.getByRole('option', { name: 'Date' }));

    expect(onChange).toHaveBeenCalledWith({ target: { value: 'd', name: undefined } });
    expect(outerClicks).not.toHaveBeenCalled();
  });

  it('does not open when disabled', async () => {
    const user = userEvent.setup();
    const { trigger } = renderSelect({ disabled: true });
    await user.click(trigger);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  /**
   * The wrapper and the trigger used to BOTH receive the caller's whole `style`.
   * A caller passing `border` therefore drew two concentric borders and one
   * passing `padding` applied it twice, which is a good part of why these read as
   * heavy boxes. Sizing still has to reach the wrapper, because the trigger is
   * `width: 100%` OF the wrapper.
   */
  describe('caller style routing', () => {
    const wrapperOf = (trigger: HTMLElement) => trigger.parentElement as HTMLElement;

    it('sends sizing to the wrapper and skin to the trigger only', () => {
      const { trigger } = renderSelect({
        style: { width: '250px', marginTop: '1rem', border: '3px solid rgb(255, 0, 0)' },
      });
      const wrapper = wrapperOf(trigger);

      expect(wrapper).toHaveStyle({ width: '250px', marginTop: '1rem' });
      // The border must appear exactly once, on the trigger.
      expect(trigger).toHaveStyle({ border: '3px solid rgb(255, 0, 0)' });
      expect(wrapper.style.border).toBe('');
    });

    it('does not let a caller padding apply twice', () => {
      const { trigger } = renderSelect({ style: { padding: '2rem' } });
      expect(wrapperOf(trigger).style.padding).toBe('');
      expect(trigger).toHaveStyle({ padding: '2rem' });
    });

    it('keeps the fit-content default when the caller sets no width', () => {
      // The filter only forwards keys the caller actually set. Copying the whole
      // object through would pass `width: undefined` and blank out the default.
      const { trigger } = renderSelect({ style: { border: '1px solid black' } });
      expect(wrapperOf(trigger)).toHaveStyle({ width: 'fit-content' });
    });

    it.each([
      ['field', '120px'],
      ['inline', ''],
      ['chip', ''],
    ] as const)(
      'reserves the 120px wrapper floor for field only (%s)',
      (variant, expectedMinWidth) => {
        // `inline` and `chip` are text-sized by definition; a 120px floor on
        // either one reintroduces the box the variants exist to remove.
        const { trigger } = renderSelect({ variant });
        expect(wrapperOf(trigger).style.minWidth).toBe(expectedMinWidth);
      },
    );

    it.each([
      ['field', '0.55rem 1rem'],
      ['chip', '0.4rem 0.85rem'],
      ['inline', '0.35rem 0.7rem'],
    ] as const)('keeps the chevron inset from the right border edge (%s)', (variant, padding) => {
      const { trigger } = renderSelect({ variant });
      expect(trigger).toHaveStyle({ padding, gap: '0.65rem' });
      const chevron = screen.getByTestId('custom-select-chevron');
      expect(chevron.style.marginInlineEnd).toBe(SELECT_CHEVRON_INSET[variant]);
      expect(chevron.style.marginInlineStart).toBe('0.25rem');
    });
  });
});

describe('selectSkin', () => {
  // The regression that motivated the rewrite: interactive states were painted
  // from fixed hex, so the evening scene got near-black text on a near-black
  // menu. Every interactive color must resolve through a token.
  const readsToken = (value: unknown) =>
    typeof value === 'string' &&
    (value.includes('var(--ml-') || value.includes('var(--color-') || value === 'transparent');

  /**
   * This used to pin the accent to brand gold and assert it was NOT Grants
   * purple (e9500ffc6). That commit was fixing a LEAK — the soft fill read a
   * generic accent token that happened to resolve purple — and the pin was the
   * blunt way to stop it. Following the workspace on purpose is a different
   * thing, and is now the requirement: the UI standard's rule is one accent per
   * workspace, so a select in Programs should be emerald and one in Grants
   * should be purple.
   *
   * What still must hold is the original invariant: no fixed foreign hex. The
   * accent resolves through `--ml-workspace-accent`, published by
   * `DashboardFrame`, and falls back to brand gold outside the dashboard.
   */
  it('follows the workspace accent, falling back to brand gold off-dashboard', () => {
    expect(SELECT_ACCENT).toContain('--ml-workspace-accent');
    expect(SELECT_ACCENT).toContain('--color-gold');
    expect(SELECT_ACCENT).toContain('#D4AF37');

    // The soft / line / ring trio is derived from the same variable, so a tab
    // switch moves all three together instead of leaving a gold ring on an
    // emerald fill.
    for (const derived of [
      SELECT_SKIN.accentSoft,
      SELECT_SKIN.accentLine,
      SELECT_SKIN.accentRing,
    ]) {
      expect(derived).toContain('--ml-workspace-accent');
      expect(derived).toContain('color-mix');
    }

    // No accent may be hardcoded to one workspace's hex — the leak this
    // originally guarded against.
    expect(SELECT_SKIN.accentSoft).not.toContain('155, 89, 182');
    expect(SELECT_SKIN.accentSoft).not.toContain('9B59B6');
  });

  /**
   * Text and fill read DIFFERENT variables, and the difference is the whole
   * evening-contrast fix. Asserted by exact identity rather than `toContain`,
   * because `--ml-workspace-accent` is a PREFIX of `--ml-workspace-accent-ink`:
   * a substring assertion passes on either one and would have caught neither the
   * regression nor a later collapse back to a single variable.
   */
  it('paints accent TEXT from the ink variable and accent FILL from the base one', () => {
    expect(SELECT_ACCENT_INK).toContain('--ml-workspace-accent-ink');
    // The ink falls back through the base accent, then to brand gold, so an
    // off-dashboard page and a frame that somehow published only the base both
    // still render something deliberate.
    expect(SELECT_ACCENT_INK).toContain('--ml-workspace-accent,');
    expect(SELECT_ACCENT_INK).toContain('#D4AF37');

    // Text roles: the ink.
    expect(SELECT_SKIN.accent).toBe(SELECT_ACCENT_INK);
    expect(optionStyle(true, false, false).color).toBe(SELECT_ACCENT_INK);
    expect(
      triggerStyle({ variant: 'field', isOpen: true, active: false, disabled: false }).color,
    ).toBe(SELECT_ACCENT_INK);

    // Fill roles: the base accent, NOT the ink. Lifting a 14% wash toward white
    // only dilutes the tint, and it carries no glyphs to make legible.
    for (const fill of [SELECT_SKIN.accentSoft, SELECT_SKIN.accentLine, SELECT_SKIN.accentRing]) {
      expect(fill).not.toContain('--ml-workspace-accent-ink');
    }
  });

  it('paints every option state from tokens, never a fixed hex', () => {
    for (const [selected, highlighted, disabled] of [
      [false, false, false],
      [false, true, false],
      [true, false, false],
      [false, false, true],
    ] as Array<[boolean, boolean, boolean]>) {
      const style = optionStyle(selected, highlighted, disabled);
      expect(readsToken(style.color) || style.color === SELECT_SKIN.accent).toBe(true);
      expect(readsToken(style.background) || style.background === SELECT_SKIN.accentSoft).toBe(
        true,
      );
    }
  });

  it('builds the menu on an opaque token, not the translucent card fill', () => {
    // `--ml-color-surface-card` is `rgba(244, 240, 228, 0.05)` in the evening
    // arm. A floating menu on it is 95% transparent, which is what shipped.
    expect(SELECT_SKIN.menu).toContain('--ml-color-bg-elevated');
    expect(SELECT_SKIN.menu).not.toContain('surface-card');
  });

  it('gives a chip no border or fill until it is actually filtering', () => {
    const resting = triggerStyle({
      variant: 'chip',
      isOpen: false,
      active: false,
      disabled: false,
    });
    expect(resting.background).toBe('transparent');
    expect(resting.border).toContain('transparent');

    const filtering = triggerStyle({
      variant: 'chip',
      isOpen: false,
      active: true,
      disabled: false,
    });
    expect(filtering.background).not.toBe('transparent');
    // Not `.not.toContain('transparent')`: the accent line is a `color-mix`
    // toward transparent, so the word appears in a perfectly visible border.
    // What matters is that it carries the accent rather than being the bare
    // `transparent` keyword.
    expect(filtering.border).not.toBe('1px solid transparent');
    expect(filtering.border).toContain('--ml-workspace-accent');
  });

  it('gives inline no box at rest but a ground once hovered or focused', () => {
    const resting = triggerStyle({
      variant: 'inline',
      isOpen: false,
      active: false,
      disabled: false,
    });
    // The whole point of the variant: nothing but the value and the chevron.
    expect(resting.background).toBe('transparent');
    expect(resting.border).toContain('transparent');
    expect(resting.boxShadow).toBe('none');

    // Hover/focus is the ONLY affordance an inline trigger has, so it must
    // actually change the ground.
    const hovered = triggerStyle({
      variant: 'inline',
      isOpen: false,
      active: false,
      disabled: false,
      hovered: true,
    });
    expect(hovered.background).not.toBe('transparent');

    // A disabled control must not pretend to be interactive.
    const disabledHover = triggerStyle({
      variant: 'inline',
      isOpen: false,
      active: false,
      disabled: true,
      hovered: true,
    });
    expect(disabledHover.background).toBe('transparent');

    const open = triggerStyle({
      variant: 'inline',
      isOpen: true,
      active: false,
      disabled: false,
    });
    expect(open.background).toContain('--ml-workspace-accent');
    expect(open.color).toContain('--ml-workspace-accent');
  });

  it('drops the resting drop-shadow from field so it reads as one line, not a box', () => {
    const resting = triggerStyle({
      variant: 'field',
      isOpen: false,
      active: false,
      disabled: false,
    });
    expect(resting.boxShadow).toBe('none');
    // It keeps its border and fill, though — a form must still show its inputs.
    expect(resting.border).toContain('--ml-color-border');
    expect(resting.background).toContain('--ml-color-surface-card');
  });
});
