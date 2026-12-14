/**
 * The receipt door (DR-007). Three things the contract needs to be true of the
 * one module allowed to produce a toast:
 *
 * 1. A partial receipt is its own shape: message plus detail, interrupting
 *    (role=alert), never dressed as success.
 * 2. Every colour is a theme token or a mix of one, so the toast flips with the
 *    scene. The hex literals this replaced did not.
 * 3. The door only opens inside the provider. A hook that quietly no-ops
 *    outside it would turn a missing provider into a silent write.
 * 4. The door is ONE object for the life of the provider. A consumer may put it
 *    in an effect's or a callback's deps; if the identity moved whenever a
 *    receipt appeared or cleared, a debounce would restart and a deep-link
 *    effect would re-run on every toast, which is what three hooks latched a
 *    ref against until this was pinned.
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TOAST_SURFACE, TOAST_TONES, ToastProvider, useToast, type ToastApi } from './Toast';

vi.mock('@/lib/sound/soundEngine', () => ({ playSound: vi.fn() }));

// framer-motion -> plain elements so enter/exit are synchronous in jsdom.
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }: any, ref: any) => {
      const { initial, animate, exit, whileHover, whileTap, transition, ...rest } = props;
      return (
        <div ref={ref} {...rest}>
          {children}
        </div>
      );
    }),
    button: React.forwardRef(({ children, ...props }: any, ref: any) => {
      const { initial, animate, exit, whileHover, whileTap, transition, ...rest } = props;
      return (
        <button ref={ref} {...rest}>
          {children}
        </button>
      );
    }),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useReducedMotion: () => false,
}));

function mount() {
  const handle: { current: ToastApi | null } = { current: null };
  function Probe() {
    handle.current = useToast();
    return null;
  }
  render(
    <ToastProvider>
      <Probe />
    </ToastProvider>,
  );
  return handle;
}

describe('the receipt door', () => {
  it('renders a partial receipt as message plus detail, interrupting, never as success', () => {
    const toast = mount();
    React.act(() => {
      toast.current!.partial('Event saved', 'The ticket types did not. Add them from the event.');
    });
    const receipt = screen.getByRole('alert');
    expect(receipt).toHaveAttribute('data-toast-type', 'warning');
    expect(receipt).toHaveTextContent('Event saved');
    expect(receipt).toHaveTextContent('The ticket types did not. Add them from the event.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('confirms a success as a status the reader can dismiss', () => {
    const toast = mount();
    React.act(() => {
      toast.current!.success('Location removed');
    });
    const receipt = screen.getByRole('status');
    expect(receipt).toHaveAttribute('data-toast-type', 'success');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the five types and paints every one of them from a theme token', () => {
    expect(Object.keys(TOAST_TONES).sort()).toEqual(
      ['error', 'info', 'permission', 'success', 'warning'].sort(),
    );
    const token = /^(?:var\(--ml-color-|color-mix\(in srgb, var\(--ml-color-)/;
    for (const [type, tone] of Object.entries(TOAST_TONES)) {
      for (const [slot, value] of Object.entries(tone)) {
        expect(value, `${type}.${slot} is not a theme token: ${value}`).toMatch(token);
      }
    }
  });

  it('hands every consumer the same door across provider re-renders and receipts', () => {
    const seen: ToastApi[] = [];
    function Probe() {
      seen.push(useToast());
      return null;
    }
    function Host({ tick }: { tick: number }) {
      return (
        <ToastProvider>
          <span>{tick}</span>
          <Probe />
        </ToastProvider>
      );
    }
    const view = render(<Host tick={0} />);
    // A parent re-render, a receipt appearing (state changes inside the
    // provider), and the receipt being dismissed: none may mint a new door.
    view.rerender(<Host tick={1} />);
    React.act(() => {
      seen[0].success('Saved');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    view.rerender(<Host tick={2} />);
    // Three renders of the probe, one per parent render. The receipt and its
    // dismissal re-rendered the provider and the container but NOT the
    // consumer, which is the stable identity doing its job: React skips a
    // context consumer whose value did not change.
    expect(seen).toHaveLength(3);
    for (const api of seen) expect(api).toBe(seen[0]);
  });

  it('paints the receipt card on the crisp white toast surface token across scenes', () => {
    expect(TOAST_SURFACE.card).toBe('var(--ml-color-toast-surface, #ffffff)');
    expect(TOAST_SURFACE.ink).toBe('var(--ml-color-toast-ink, #111827)');
    const toast = mount();
    React.act(() => {
      toast.current!.success('Card added');
    });
    const receipt = screen.getByRole('status');
    expect(receipt.style.background).toContain('var(--ml-color-toast-surface');
  });

  it('supports detail copy, donor workspace routing accent, and an inline jump action that dismisses on click', () => {
    const onJump = vi.fn();
    const toast = mount();
    React.act(() => {
      toast.current!.info('Added to your Donors workspace', {
        detail: '"Monthly gifts by supporter tier" was placed in Donors.',
        accent: 'donors',
        duration: 8000,
        action: { label: 'Open Donors', onClick: onJump },
      });
    });
    const receipt = screen.getByRole('status');
    expect(receipt).toHaveAttribute('data-toast-accent', 'donors');
    expect(receipt).toHaveTextContent('Added to your Donors workspace');
    expect(receipt).toHaveTextContent('"Monthly gifts by supporter tier" was placed in Donors.');

    fireEvent.click(screen.getByRole('button', { name: 'Open Donors' }));
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders access-blocked permission receipts as interrupting alerts with detail copy', () => {
    const toast = mount();
    React.act(() => {
      toast.current!.permission("Can't create card: no access to Donor giving records", {
        detail:
          'Your role (Volunteer) does not have permission to view donor giving records, so Phil stopped before drafting this card. Ask an admin if your team needs a shared view.',
      });
    });
    const receipt = screen.getByRole('alert');
    expect(receipt).toHaveAttribute('data-toast-type', 'permission');
    expect(receipt).toHaveTextContent("Can't create card: no access to Donor giving records");
    expect(receipt).toHaveTextContent('Phil stopped before drafting this card');
  });

  it('refuses to open outside the provider rather than swallowing the receipt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // jsdom reports the render throw as an uncaught window error and prints its
    // stack past the console spy. Cancelling that one event keeps the expected
    // throw quiet; the assertion below still fails if nothing throws.
    const quiet = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', quiet);
    function Orphan() {
      useToast();
      return null;
    }
    try {
      expect(() => render(<Orphan />)).toThrow(/within ToastProvider/);
    } finally {
      window.removeEventListener('error', quiet);
    }
  });
});
