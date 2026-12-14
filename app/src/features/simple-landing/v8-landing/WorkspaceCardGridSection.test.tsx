import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceCardGridSection } from './WorkspaceCardGridSection';

let styleObserver: MutationObserver | null = null;

function sanitizeCssForJsdom(css: string): string {
  if (css.includes('_v8Dock_') || css.includes('_railAccount_')) return '';
  return css.replace(/[^{}]*:focus-visible[^{}]*\{[^}]*\}/g, '');
}

function stripFocusVisibleRules(): void {
  for (const el of document.head.querySelectorAll('style')) {
    const css = el.textContent ?? '';
    if (
      css.includes('_v8Dock_') ||
      css.includes('_railAccount_') ||
      css.includes(':focus-visible')
    ) {
      el.textContent = sanitizeCssForJsdom(css);
    }
  }
}

describe('WorkspaceCardGridSection', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }),
    );
    stripFocusVisibleRules();
    styleObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const target = m.target instanceof Element ? m.target : m.target.parentElement;
        const css = target?.textContent ?? '';
        if (
          target?.tagName === 'STYLE' &&
          (css.includes('_v8Dock_') ||
            css.includes('_railAccount_') ||
            css.includes(':focus-visible'))
        ) {
          target.textContent = sanitizeCssForJsdom(css);
        } else {
          stripFocusVisibleRules();
        }
      }
    });
    styleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
  });

  afterEach(() => {
    styleObserver?.disconnect();
    styleObserver = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('mounts the actual V8 workspace rail, card grid, and Phil pill bar with live approvals', async () => {
    render(<WorkspaceCardGridSection reducedMotion />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    const homeTab = screen.getByRole('tab', { name: /Home/i });
    expect(homeTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText(/LIVE WORKSPACE/i)).toBeNull();
    expect(screen.queryByText(/One governed workspace across every room/i)).toBeNull();

    const orgHeaders = await screen.findAllByText('Oak Street Community Center');
    expect(orgHeaders.length).toBeGreaterThan(0);
    expect(await screen.findByText('Recent activity')).toBeInTheDocument();

    fireEvent.keyDown(homeTab, { key: 'ArrowRight' });
    const financesTab = screen.getByRole('tab', { name: /Finances/i });
    expect(financesTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Funds and restrictions')).toBeInTheDocument();

    fireEvent.keyDown(financesTab, { key: 'ArrowLeft' });
    expect(homeTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Recent activity')).toBeInTheDocument();

    const openBtn = await screen.findByRole('button', { name: 'Open Recent activity' });
    fireEvent.click(openBtn);

    const approveBtn = await screen.findByRole('button', { name: /Approve & Stamp/i });
    fireEvent.click(approveBtn);
    expect(await screen.findByText('Verified in Record')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByTestId('in-laptop-card-sheet')).toBeNull());
  }, 30_000);

  it('cycles rooms and acts over the mounted workspace when reducedMotion is false', async () => {
    vi.useFakeTimers();
    render(<WorkspaceCardGridSection reducedMotion={false} />);

    await act(async () => {
      await vi.dynamicImportSettled();
    });

    expect(screen.getByRole('button', { name: /Pause .* walkthrough/i })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getAllByText(/Inspecting card/i).length).toBeGreaterThan(0);

    act(() => {
      vi.advanceTimersByTime(5600);
    });
    expect(screen.getByRole('tab', { name: /Finances/i })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Pause .* walkthrough/i }));
    expect(screen.getByRole('button', { name: /Resume .* walkthrough/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Resume .* walkthrough/i }));
    expect(screen.getByRole('button', { name: /Pause .* walkthrough/i })).toBeInTheDocument();
  });
});
