import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider, useTheme } from './ThemeContext';

const STORAGE_THEME_KEY = 'theme';
const STORAGE_SKIN_KEY = 'themeSkin';

function Probe() {
  const { themeMode, themeSkin, setThemeMode, setThemeSkin, toggleThemeMode } = useTheme();
  return (
    <div>
      <span data-testid="mode">{themeMode}</span>
      <span data-testid="skin">{themeSkin}</span>
      <button type="button" onClick={() => setThemeMode('dark')}>
        go-dark
      </button>
      <button type="button" onClick={() => setThemeSkin('glass')}>
        go-glass
      </button>
      <button type="button" onClick={() => toggleThemeMode()}>
        toggle
      </button>
    </div>
  );
}

describe('ThemeContext', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-skin');
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('defaults to light mode and default skin', () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('mode').textContent).toBe('light');
    expect(screen.getByTestId('skin').textContent).toBe('default');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-skin')).toBe('default');
  });

  it('migrates legacy localStorage.theme', () => {
    localStorage.setItem(STORAGE_THEME_KEY, 'dark');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('mode').textContent).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('updates data-theme and data-skin on the document root', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    await act(async () => {
      await user.click(screen.getByText('go-dark'));
    });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    await act(async () => {
      await user.click(screen.getByText('go-glass'));
    });
    expect(document.documentElement.getAttribute('data-skin')).toBe('glass');
  });

  it('toggleThemeMode flips light/dark', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    await act(async () => {
      await user.click(screen.getByText('toggle'));
    });
    expect(screen.getByTestId('mode').textContent).toBe('dark');
    expect(localStorage.getItem(STORAGE_THEME_KEY)).toBe('dark');

    await act(async () => {
      await user.click(screen.getByText('toggle'));
    });
    expect(screen.getByTestId('mode').textContent).toBe('light');
  });
});
