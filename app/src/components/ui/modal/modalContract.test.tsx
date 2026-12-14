/**
 * The overlay dismissal contract.
 *
 * These assert the STRUCTURAL half of the guarantees: portal target, layering
 * numbers, escape ownership, click routing, scroll-lock accounting, focus
 * restore and labelling. jsdom does not composite, so it cannot prove an
 * overlay actually paints above the workspace window. That half is verified in
 * a real browser; see the migration notes.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Modal } from '../Modal';
import { zIndex } from '@styles/tokens';
import { openOverlayCount, resetOverlayRuntime } from './overlayRuntime';

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function layerOf(dialog: HTMLElement): number {
  // container > [backdrop, card]; the container carries the z-index.
  const container = dialog.parentElement as HTMLElement;
  return Number(container.style.zIndex);
}

describe('Modal: portal and layering', () => {
  it('portals to document.body, escaping any ancestor stacking context', () => {
    const { container } = render(
      <div style={{ position: 'relative', zIndex: 1 }}>
        <Modal isOpen onClose={() => {}} aria-label="Portalled">
          <Modal.Body>inside</Modal.Body>
        </Modal>
      </div>,
    );
    const dialog = screen.getByRole('dialog');
    // Not a descendant of the z-index:1 host, which is exactly the DashboardFrame
    // `<main>` trap that no z-index value can escape.
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('paints the default plate from scene tokens and scrolls tall content', () => {
    render(
      <Modal isOpen onClose={() => {}} aria-label="Plate">
        <div style={{ height: 2000 }}>tall</div>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Plate' });
    expect(dialog.style.background).toContain('var(--ml-color-surface-card');
    expect(dialog.style.color).toContain('var(--ml-color-text-primary');
    expect(dialog.style.overflowY).toBe('auto');
    expect(dialog.style.background).not.toMatch(/#fff(?:fff)?/i);
    expect(dialog.contains(screen.getByText('tall'))).toBe(true);
  });

  it('layers from the token scale, above the workspace window by default', () => {
    render(
      <Modal isOpen onClose={() => {}} aria-label="Layered">
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    expect(layerOf(screen.getByRole('dialog'))).toBe(zIndex.workspaceWindow);
  });

  it('promotes a nested dialog above its parent automatically', () => {
    render(
      <Modal isOpen onClose={() => {}} aria-label="Outer">
        <Modal.Body>
          outer
          <Modal isOpen onClose={() => {}} aria-label="Inner">
            <Modal.Body>inner</Modal.Body>
          </Modal>
        </Modal.Body>
      </Modal>,
    );
    const outer = screen.getByRole('dialog', { name: 'Outer' });
    const inner = screen.getByRole('dialog', { name: 'Inner' });
    expect(layerOf(outer)).toBe(zIndex.workspaceWindow);
    expect(layerOf(inner)).toBe(zIndex.workspaceDialog);
    expect(layerOf(inner)).toBeGreaterThan(layerOf(outer));
  });
});

describe('Modal: dismissal routing', () => {
  it('does NOT close when a click inside the card bubbles out', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} aria-label="Card">
        <Modal.Body>
          <button>deep inside</button>
        </Modal.Body>
      </Modal>,
    );
    fireEvent.click(screen.getByText('deep inside'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes only on a true backdrop click, not on a bubbled one', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} aria-label="Backdrop">
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    const backdrop = screen.getByTestId('modal-backdrop');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape closes only the topmost overlay, leaving the parent open', () => {
    const onCloseOuter = vi.fn();
    const onCloseInner = vi.fn();
    render(
      <Modal isOpen onClose={onCloseOuter} aria-label="Outer">
        <Modal.Body>
          <Modal isOpen onClose={onCloseInner} aria-label="Inner">
            <Modal.Body>inner</Modal.Body>
          </Modal>
        </Modal.Body>
      </Modal>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseInner).toHaveBeenCalledTimes(1);
    expect(onCloseOuter).not.toHaveBeenCalled();
  });

  it("the inner dialog's close button does not take the parent down with it", () => {
    // The reported failure: DiscoveryProfileSheet nested ShareModal inside its
    // own closing backdrop, so clicking ShareModal's X closed the whole sheet.
    const onCloseParent = vi.fn();
    function Nested() {
      const [inner, setInner] = React.useState(true);
      return (
        <Modal isOpen onClose={onCloseParent} aria-label="Parent">
          <Modal.Body>
            parent body
            <Modal isOpen={inner} onClose={() => setInner(false)} aria-label="Child">
              <Modal.Header title="Child" onClose={() => setInner(false)} />
              <Modal.Body>child body</Modal.Body>
            </Modal>
          </Modal.Body>
        </Modal>
      );
    }
    render(<Nested />);
    expect(screen.getByText('child body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    // The child's own state flipped; the parent was never asked to close, and
    // its content is still mounted.
    expect(onCloseParent).not.toHaveBeenCalled();
    expect(screen.getByText(/parent body/)).toBeInTheDocument();
    // The child's removal rides an AnimatePresence exit, which jsdom does not
    // drive to completion. That the child DISAPPEARS is verified in a browser;
    // what matters here is that the parent was not asked to close.
  });
});

describe('Modal: scroll lock accounting', () => {
  it('survives out-of-order teardown instead of freezing the page', () => {
    // The old per-modal save/restore leaked here: the outer captured '' and the
    // inner captured 'hidden', so closing the outer first then the inner left
    // `overflow: hidden` on <body> forever, which reads as a frozen page.
    function Pair({ outer, inner }: { outer: boolean; inner: boolean }) {
      return (
        <>
          <Modal isOpen={outer} onClose={() => {}} aria-label="Outer">
            <Modal.Body>o</Modal.Body>
          </Modal>
          <Modal isOpen={inner} onClose={() => {}} aria-label="Inner">
            <Modal.Body>i</Modal.Body>
          </Modal>
        </>
      );
    }
    const { rerender } = render(<Pair outer inner />);
    expect(document.body.style.overflow).toBe('hidden');

    rerender(<Pair outer={false} inner />); // parent closes first
    expect(document.body.style.overflow).toBe('hidden');

    rerender(<Pair outer={false} inner={false} />);
    expect(document.body.style.overflow).toBe('');
  });

  it('drops overlays out of the stack when they close', () => {
    const { rerender } = render(
      <Modal isOpen onClose={() => {}} aria-label="Tracked">
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    expect(openOverlayCount()).toBe(1);
    rerender(
      <Modal isOpen={false} onClose={() => {}} aria-label="Tracked">
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    expect(openOverlayCount()).toBe(0);
  });
});

describe('Modal: focus and labelling', () => {
  it('restores focus to the invoker when it closes', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open me</button>
          <Modal isOpen={open} onClose={() => setOpen(false)} aria-label="Focus">
            <Modal.Body>x</Modal.Body>
          </Modal>
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByText('open me');
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(document.activeElement).not.toBe(opener);
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(document.activeElement).toBe(opener);
  });

  it('keeps Tab inside the dialog', () => {
    render(
      <Modal isOpen onClose={() => {}} aria-label="Trap">
        <Modal.Body>
          <button>first</button>
          <button>last</button>
        </Modal.Body>
      </Modal>,
    );
    const first = screen.getByText('first');
    const last = screen.getByText('last');
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('wires aria-labelledby from Modal.Header without the caller passing one', () => {
    render(
      <Modal isOpen onClose={() => {}}>
        <Modal.Header title="Organizational Knowledge" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy as string)?.textContent).toBe(
      'Organizational Knowledge',
    );
  });
});

describe('Modal: dismissal does not depend on the animation finishing', () => {
  /**
   * The exit runs on requestAnimationFrame. A hidden tab delivers no frames at
   * all and a blocked main thread delivers them late, so "the overlay leaves
   * when the animation says so" is not a guarantee. Frozen here on purpose:
   * these two assertions are the whole reason the page cannot end up frozen
   * behind an invisible backdrop.
   */
  function freezeFrames() {
    return vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
  }

  it('makes a closing overlay click-through from the first frame', () => {
    const frames = freezeFrames();
    try {
      const { rerender } = render(
        <Modal isOpen onClose={() => {}} aria-label="Closing">
          <div>body</div>
        </Modal>,
      );
      const container = screen.getByRole('dialog').parentElement as HTMLElement;
      expect(container.style.pointerEvents).toBe('auto');

      rerender(
        <Modal isOpen={false} onClose={() => {}} aria-label="Closing">
          <div>body</div>
        </Modal>,
      );

      // It may still be mounted (that is the stall), but it can no longer
      // swallow a click meant for the page underneath.
      const stillThere = screen.queryByRole('dialog');
      if (stillThere) {
        expect((stillThere.parentElement as HTMLElement).style.pointerEvents).toBe('none');
      }
    } finally {
      frames.mockRestore();
    }
  });

  it('removes a presence node whose exit never completes', () => {
    vi.useFakeTimers();
    const frames = freezeFrames();
    try {
      const { rerender } = render(
        <Modal isOpen onClose={() => {}} aria-label="Stalled">
          <div>body</div>
        </Modal>,
      );
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      rerender(
        <Modal isOpen={false} onClose={() => {}} aria-label="Stalled">
          <div>body</div>
        </Modal>,
      );

      act(() => {
        vi.advanceTimersByTime(1200);
      });

      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      frames.mockRestore();
      vi.useRealTimers();
    }
  });
});
