import { describe, expect, it, vi } from 'vitest';

// The helpers only need two names from the shell constants, and the real module
// re-exports the whole Phil barrel; stubbing it keeps this a pure-logic test.
vi.mock('../v2/DashboardFrame/constants', () => ({
  CONNECTED_TOOLS_KEY: 'connected-tools',
  readRailConnectedTools: () => [],
}));

import { cwFor, cwVars } from './v8RailHelpers';

const WORKSPACE_COLOR_KEYS = [
  'home',
  'finances',
  'grants',
  'donors',
  'programs',
  'events',
  'campaigns',
  'team',
  'team-chat',
  'verification',
  'cases',
  'auditing',
] as const;

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => {
    const srgb = Number.parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('v8 rail colour keys', () => {
  /**
   * `cwFor` falls back to `programs` for an id it has no palette for, and the
   * rail derives the pill's `data-cw`, its `grid-nav-<cw>` test id and its
   * accent from the answer. A new workspace without its own key would wear the
   * Programs colours and collide with the Programs pill's test id.
   */
  it('gives Team Chat its own key and accent, apart from Team and Programs', () => {
    expect(cwFor('team-chat')).toBe('team-chat');
    expect(cwFor('team')).toBe('team');
    expect(cwVars('team-chat', false)).toEqual({
      '--v8r-accent': '#0891b2',
      '--v8r-badge-bg': '#0e7490',
      '--v8r-badge-ink': '#ffffff',
    });
    expect(cwVars('team-chat', true)).toEqual({
      '--v8r-accent': '#22d3ee',
      '--v8r-badge-bg': '#22d3ee',
      '--v8r-badge-ink': '#09090b',
    });
    expect(cwVars('team-chat', false)).not.toEqual(cwVars('team', false));
    expect(cwVars('team-chat', false)).not.toEqual(cwVars('programs', false));
  });

  it('keeps the existing mappings: Finances, Four Rooms accents, custom workspaces and the fallback', () => {
    expect(cwFor('financials')).toBe('finances');
    expect(cwFor('cases')).toBe('cases');
    expect(cwFor('auditing')).toBe('auditing');
    expect(cwVars('cases', false)['--v8r-accent' as keyof ReturnType<typeof cwVars>]).toBe(
      '#2563eb',
    );
    expect(cwVars('auditing', false)['--v8r-accent' as keyof ReturnType<typeof cwVars>]).toBe(
      '#9b59b6',
    );
    expect(cwFor('custom:events:1')).toBe('events');
    expect(cwFor('not-a-workspace')).toBe('programs');
    expect(cwVars('not-a-key', false)).toEqual(cwVars('programs', false));
  });

  it('provides contrast-safe (>= 4.5:1) workspace-colored notification badge tokens in morning and evening', () => {
    for (const key of WORKSPACE_COLOR_KEYS) {
      for (const evening of [false, true]) {
        const vars = cwVars(key, evening) as Record<string, string>;
        expect(vars['--v8r-badge-bg'], `${key} evening=${String(evening)} bg`).toMatch(
          /^#[0-9a-f]{6}$/i,
        );
        expect(vars['--v8r-badge-ink'], `${key} evening=${String(evening)} ink`).toMatch(
          /^#[0-9a-f]{6}$/i,
        );
        expect(
          contrastRatio(vars['--v8r-badge-ink']!, vars['--v8r-badge-bg']!),
          `${key} evening=${String(evening)} contrast`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }

    const primaryMorningFills = ['home', 'finances', 'grants', 'donors', 'programs'].map(
      (key) => (cwVars(key, false) as Record<string, string>)['--v8r-badge-bg'],
    );
    expect(new Set(primaryMorningFills).size).toBe(5);
  });
});
