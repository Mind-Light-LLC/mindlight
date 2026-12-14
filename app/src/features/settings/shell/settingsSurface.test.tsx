import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SettingsGroup, SettingsRow } from './SettingsGroup';
import { SettingsLayout } from './SettingsLayout';
import { SettingsField } from './SettingsField';
import { SettingsSaveBar } from './SettingsSaveBar';
import { SETTINGS_THEME as T } from './settingsTheme';

/**
 * These lock the three properties that made Settings read as a stack of
 * unrelated screens. Each one regressed silently before, because nothing
 * asserted it and the panels were only ever looked at one at a time.
 */

describe('SettingsGroup', () => {
  afterEach(cleanup);

  /**
   * THE regression this whole cell exists to stop. A default group must paint
   * no fill: the workspace canvas showing through is what makes a panel read as
   * part of the window instead of a white plate laid over it.
   */
  it('paints no fill by default, so the workspace canvas shows through', () => {
    const { container } = render(
      <SettingsGroup title="Identity">
        <SettingsRow label="Name" first />
      </SettingsGroup>,
    );
    const surface = container.querySelector('section > div:last-of-type') as HTMLElement;
    expect(surface.style.background).toBe('transparent');
    expect(surface.style.boxShadow).toBe('none');
  });

  it('paints a raised surface only when asked for one', () => {
    const { container } = render(
      <SettingsGroup title="Connected" tone="raised">
        <SettingsRow label="Stripe" first />
      </SettingsGroup>,
    );
    const surface = container.querySelector('section > div:last-of-type') as HTMLElement;
    expect(surface.style.background).toBe(T.card);
    expect(surface.style.background).not.toBe('transparent');
  });

  it('renders its title once, never doubling the panel heading', () => {
    render(
      <SettingsGroup title="Chief contact">
        <SettingsRow label="Name" first />
      </SettingsGroup>,
    );
    expect(screen.getAllByText('Chief contact')).toHaveLength(1);
  });
});

describe('SettingsField', () => {
  afterEach(cleanup);

  it('binds its label to its control so clicking the label focuses the input', () => {
    render(<SettingsField label="Organization name" value="All Peoples" onChange={vi.fn()} />);
    const input = screen.getByLabelText('Organization name') as HTMLInputElement;
    expect(input.value).toBe('All Peoples');
  });

  it('announces a validation message and marks the control invalid', () => {
    render(
      <SettingsField
        label="Organization name"
        value=""
        onChange={vi.fn()}
        error="An organization needs a name."
      />,
    );
    const input = screen.getByLabelText('Organization name');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('An organization needs a name.');
  });

  it('reports every keystroke to its owner', () => {
    const onChange = vi.fn();
    render(<SettingsField label="Email" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.org' } });
    expect(onChange).toHaveBeenCalledWith('a@b.org');
  });
});

describe('SettingsSaveBar', () => {
  afterEach(cleanup);

  /**
   * A save bar that is always on screen trains people to ignore it. It appears
   * only when something is genuinely unsaved.
   */
  it('is absent until the form is dirty', () => {
    const { container } = render(<SettingsSaveBar dirty={false} onSave={vi.fn()} />);
    expect(container.textContent).toBe('');
  });

  it('names the action rather than saying Submit', () => {
    render(<SettingsSaveBar dirty onSave={vi.fn()} saveLabel="Save organization profile" />);
    expect(screen.getByRole('button', { name: /save organization profile/i })).toBeTruthy();
  });

  it('refuses to save while a validation message blocks it, and says why', () => {
    const onSave = vi.fn();
    render(<SettingsSaveBar dirty onSave={onSave} blockedReason="An organization needs a name." />);
    const save = screen.getByRole('button', { name: /save changes/i }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.getByText('An organization needs a name.')).toBeTruthy();
  });

  it('offers Discard beside Save while dirty, and drops it while saving', () => {
    const { rerender } = render(<SettingsSaveBar dirty onSave={vi.fn()} onDiscard={vi.fn()} />);
    expect(screen.getByRole('button', { name: /discard/i })).toBeTruthy();
    rerender(<SettingsSaveBar dirty saving onSave={vi.fn()} onDiscard={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /discard/i })).toBeNull();
  });
});

describe('SettingsLayout', () => {
  afterEach(cleanup);

  it('paints a white background with light color-scheme tokens instead of tan', () => {
    const { container } = render(
      <SettingsLayout activePanel="org-profile" canManage onNavigate={vi.fn()}>
        <div>Body</div>
      </SettingsLayout>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.background).toBe(T.canvas);
    expect(root.style.colorScheme).toBe('light');
    expect(root.style.getPropertyValue('--ml-color-bg-app')).toBe('#ffffff');
  });
});

describe('Settings surface tokens', () => {
  /** No brown on white (2026-11-16): accent and every gold button read as ink. */
  it('resolves the accent and the gold button tokens to neutral ink', async () => {
    const { SETTINGS_SURFACE_VARS } = await import('./settingsTheme');
    const vars = SETTINGS_SURFACE_VARS as Record<string, string>;
    expect(vars['--ml-color-accent-gold']).toBe('#18181b');
    expect(vars['--ml-glass-button-gold-bg']).toBe('#18181b');
    expect(vars['--ml-glass-button-gold-ink']).toBe('#fafafa');
    const warm = /146,\s*112,\s*44|212,\s*175,\s*55|#8b6c2f|#d4af37|#3a2c05/i;
    for (const value of Object.values(vars)) expect(String(value)).not.toMatch(warm);
    expect(T.gold).not.toMatch(warm);
    expect(T.ring).not.toMatch(warm);
  });
});
