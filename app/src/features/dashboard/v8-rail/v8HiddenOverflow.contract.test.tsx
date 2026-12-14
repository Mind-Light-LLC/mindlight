import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WORKSPACE_REGISTRY } from '@config/workspaceRegistry';
import { DASHBOARD_PAGE_INSET } from '../v2/DashboardFrame';
import { V8_INNER_SCROLL_ROOTS, computeV8SurfaceStyle } from './useV8ShellEffects';

/**
 * Hidden overflow is legal only for a page that scrolls inside itself.
 * A tall child on every other tab has to be reachable on the shell scroller.
 */
const INNER_SCROLLER_FILES: Record<(typeof V8_INNER_SCROLL_ROOTS)[number], string> = {
  phil: 'src/features/phil/PhilWorkspaceBody.tsx',
  'team-chat': 'src/features/team/internal/components/chat/MessageList.tsx',
};

const SAMPLE_TABS = [
  ...WORKSPACE_REGISTRY.map((entry) => entry.id),
  'team:directory',
  'programs:workspace:prog-1',
  'programs:enrolled',
  'phil:overview',
  'team-chat:general',
  'overview',
  'trail',
  'about',
  'impact',
  'volunteers',
];

function shellFor(tab: string, tall: boolean) {
  const style = computeV8SurfaceStyle(tab);
  return render(
    <div
      data-testid="shell"
      style={{
        height: 160,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflowY: style.overflowY,
      }}
    >
      {style.overflowY === 'hidden' ? (
        <div data-testid="inner" style={{ flex: 1, minHeight: 0, height: 160, overflowY: 'auto' }}>
          <div data-testid="tall" style={{ height: tall ? 480 : 40 }} />
        </div>
      ) : (
        <div data-testid="tall" style={{ height: tall ? 480 : 40 }} />
      )}
    </div>,
  );
}

describe('v8 hidden overflow', () => {
  it('hides the shell only for pages that own an inner scroller', () => {
    for (const tab of SAMPLE_TABS) {
      const root = tab.split(':')[0];
      const style = computeV8SurfaceStyle(tab);
      if ((V8_INNER_SCROLL_ROOTS as readonly string[]).includes(root)) {
        expect(style).toEqual({ overflowY: 'hidden', padding: 0 });
      } else if (style.padding === 0) {
        expect(style.overflowY).toBe('auto');
      } else {
        expect(style).toEqual({ overflowY: 'auto', padding: DASHBOARD_PAGE_INSET });
      }
    }
  });

  it('keeps a tall child scrollable on every hidden-overflow tab', () => {
    for (const root of V8_INNER_SCROLL_ROOTS) {
      const source = readFileSync(
        resolve(root === 'phil' ? INNER_SCROLLER_FILES.phil : INNER_SCROLLER_FILES['team-chat']),
        'utf8',
      );
      expect(source).toContain(
        root === 'phil'
          ? 'data-testid="phil-thread-scroller"'
          : 'data-testid="team-chat-message-scroller"',
      );
      expect(source).toContain("overflowY: 'auto'");
      expect(source).not.toContain("scrollbarWidth: 'none'");

      const view = shellFor(root, true);
      const shell = screen.getByTestId('shell');
      const inner = screen.getByTestId('inner');
      expect(shell.style.overflowY).toBe('hidden');
      expect(inner.style.overflowY).toBe('auto');
      expect(inner.contains(screen.getByTestId('tall'))).toBe(true);
      expect(
        Number.parseFloat((inner.firstElementChild as HTMLElement).style.height),
      ).toBeGreaterThan(160);
      view.unmount();
    }
  });

  it('scrolls a tall child on the shell for team and a program workspace', () => {
    for (const tab of ['team', 'programs:workspace:prog-1']) {
      const view = shellFor(tab, true);
      const shell = screen.getByTestId('shell');
      expect(shell.style.overflowY).toBe('auto');
      expect(shell.contains(screen.getByTestId('tall'))).toBe(true);
      expect(Number.parseFloat(screen.getByTestId('tall').style.height)).toBeGreaterThan(160);
      view.unmount();
    }
  });
});

describe('v8 main column', () => {
  it('does not hide .v8Main under 767px', () => {
    const css = readFileSync(resolve('src/features/dashboard/v8-rail/v8Rail.module.css'), 'utf8');
    expect(css).not.toMatch(/999999[\s\S]{0,120}\.v8Main/);
    expect(css).toContain('@media (max-width: 767px)');
  });
});
