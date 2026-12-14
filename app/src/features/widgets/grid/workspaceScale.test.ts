// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { computeWorkspaceScale, useWorkspaceScale, workspaceScaleCssVars } from './workspaceScale';

describe('computeWorkspaceScale', () => {
  it('returns canonical baseline metrics at 1440x900', () => {
    const m = computeWorkspaceScale(1440, 900);
    expect(m.scale).toBe(1);
    expect(m.railScale).toBe(1);
    expect(m.railWidth).toBe(200);
    expect(m.railCollapsedWidth).toBe(56);
    expect(m.gap).toBe(14);
    expect(m.rowHeight).toBe(158);
    expect(m.sidePortalStandardWidth).toBe(432);
    expect(m.sidePortalWideWidth).toBe(605);
    expect(m.footPadding).toBe(108);
  });

  it('scales down cleanly on compact 13-inch laptops (1280x800)', () => {
    const m = computeWorkspaceScale(1280, 800);
    expect(m.scale).toBeCloseTo(0.953, 3);
    expect(m.railScale).toBeCloseTo(0.953, 3);
    expect(m.railWidth).toBe(191);
    expect(m.rowHeight).toBeGreaterThanOrEqual(136);
    expect(m.rowHeight).toBeLessThan(158);
    expect(m.sidePortalStandardWidth).toBe(384);
  });

  it('gives 27-inch / 4K monitors (2560x1440) Option B scale and a prominent 298px side rail', () => {
    const m = computeWorkspaceScale(2560, 1440);
    expect(m.scale).toBe(1.24);
    expect(m.railScale).toBe(1.35);
    expect(m.railWidth).toBe(298);
    expect(m.railCollapsedWidth).toBe(76);
    expect(m.gap).toBe(17);
    expect(m.rowHeight).toBeGreaterThanOrEqual(250);
    expect(m.rowHeight).toBeLessThanOrEqual(266);
    expect(m.sidePortalStandardWidth).toBe(680);
    expect(m.sidePortalWideWidth).toBe(960);
  });

  it('collapses fixed rail widths to 0 below the 768px mobile drawer breakpoint', () => {
    const m = computeWorkspaceScale(390, 844);
    expect(m.railWidth).toBe(0);
    expect(m.railCollapsedWidth).toBe(0);
    expect(m.rowHeight).toBe(164);
  });

  it('falls back to 1440x900 baseline when viewport values are non-finite or non-positive', () => {
    const fallback = computeWorkspaceScale(Number.NaN, -10);
    expect(fallback).toEqual(computeWorkspaceScale(1440, 900));
  });
});

describe('workspaceScaleCssVars', () => {
  it('formats every --ws-* CSS custom property cleanly', () => {
    const vars = workspaceScaleCssVars(computeWorkspaceScale(2560, 1440)) as Record<string, string>;
    expect(vars['--ws-scale']).toBe('1.24');
    expect(vars['--ws-rail-scale']).toBe('1.35');
    expect(vars['--ws-rail-w']).toBe('298px');
    expect(vars['--ws-active-rail-w']).toBe('298px');
    expect(vars['--ws-portal-wide-w']).toBe('960px');
    expect(vars['--ws-phil-h']).toBe('74px');
  });
});

describe('useWorkspaceScale', () => {
  it('stays inactive with canonical 172px/14px defaults outside [data-v8-shell="true"]', () => {
    const { result, unmount } = renderHook(() => useWorkspaceScale());
    expect(result.current.active).toBe(false);
    expect(result.current.rowHeight).toBe(172);
    expect(result.current.gap).toBe(14);
    unmount();
  });

  it('reads initial window dimensions and updates when the window resizes inside [data-v8-shell="true"]', () => {
    const prevW = window.innerWidth;
    const prevH = window.innerHeight;
    const shell = document.createElement('div');
    shell.setAttribute('data-v8-shell', 'true');
    document.body.appendChild(shell);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });

    try {
      const { result, unmount } = renderHook(() => useWorkspaceScale());
      expect(result.current.active).toBe(true);
      expect(result.current.railWidth).toBe(200);

      act(() => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 2560 });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1440 });
        window.dispatchEvent(new Event('resize'));
      });
      expect(result.current.railWidth).toBe(298);
      expect(result.current.railScale).toBe(1.35);

      unmount();
    } finally {
      shell.remove();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevW });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevH });
    }
  });
});
