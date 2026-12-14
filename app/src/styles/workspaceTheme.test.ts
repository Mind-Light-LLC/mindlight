import { describe, expect, it } from 'vitest';
import {
  ON_ACCENT,
  WORKSPACE_ROOT_PROPS,
  WORKSPACE_TOKEN_NAMES,
  defineWorkspaceTheme,
} from './workspaceTheme';

describe('defineWorkspaceTheme', () => {
  const theme = defineWorkspaceTheme({
    id: 'events',
    accentHex: '#2563eb',
    accentVar: '--ml-accent-events',
    accentFallback: '#1d4ed8',
    accentSoftVar: '--ml-accent-events-soft',
    accentSoftFallback: 'rgba(37, 99, 235, 0.12)',
  });

  it('exposes the exact canonical token key set and root data attributes', () => {
    expect(theme.id).toBe('events');
    expect(theme.ACCENT).toBe('#2563eb');
    expect(ON_ACCENT).toBe('#ffffff');
    expect(theme.ROOT_PROPS).toEqual(WORKSPACE_ROOT_PROPS);
    expect(Object.keys(theme.TOKENS).sort()).toEqual([...WORKSPACE_TOKEN_NAMES].sort());
  });

  it('uses neutral elevated tokens and binds accent CSS variables with light fallbacks', () => {
    expect(theme.TOKENS.bgApp).toBe('var(--ml-elev-0, #fafafa)');
    expect(theme.TOKENS.bgSurface).toBe('var(--ml-color-bg-surface, #f4f4f5)');
    expect(theme.TOKENS.bgElevated).toBe('var(--ml-elev-2, #fdfdfd)');
    expect(theme.TOKENS.onInkFill).toBe('var(--ml-elev-0, #fcfcfa)');
    expect(theme.TOKENS.accent).toBe('var(--ml-accent-events, #1d4ed8)');
    expect(theme.TOKENS.accentSoft).toBe('var(--ml-accent-events-soft, rgba(37, 99, 235, 0.12))');
  });

  it('returns neutral glass and accent-tinted glass style objects', () => {
    const neutral = theme.glass('surface');
    const selected = theme.accentGlass('surface');
    expect(typeof neutral).toBe('object');
    expect(typeof selected).toBe('object');
  });
});
