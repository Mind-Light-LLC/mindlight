import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import ServiceDetailModal from './ServiceDetailModal';

/** The demo dashboard's module card on the Modal contract (D1.1c). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(active: string | null = 'grant') {
  const setActiveServiceModal = vi.fn();
  const utils = render(
    <ServiceDetailModal
      activeServiceModal={active}
      setActiveServiceModal={setActiveServiceModal}
      setActiveTab={vi.fn()}
      navigate={vi.fn()}
    />,
  );
  return { ...utils, setActiveServiceModal };
}

describe('ServiceDetailModal contract', () => {
  it('renders nothing while no module is active', () => {
    renderModal(null);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a dialog labelled by the module, portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderModal('grant');
    const dialog = screen.getByRole('dialog', { name: 'Grant Management' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('button', { name: 'Got it. Explore Module' })).toHaveFocus();
    expect(screen.getByText(/Agentic Workflow/)).toBeInTheDocument();
  });

  it('closes on Escape and on the scrim', () => {
    const { setActiveServiceModal } = renderModal('donor');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(setActiveServiceModal).toHaveBeenCalledWith(null);
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(setActiveServiceModal).toHaveBeenCalledTimes(2);
  });

  it('keeps Tab inside the dialog', () => {
    renderModal('campaign');
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
    expect(items.length).toBeGreaterThan(1);
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    function Host() {
      const [active, setActive] = React.useState<string | null>(null);
      return (
        <>
          <button type="button" onClick={() => setActive('financial')}>
            Financials
          </button>
          <ServiceDetailModal
            activeServiceModal={active}
            setActiveServiceModal={setActive}
            setActiveTab={vi.fn()}
            navigate={vi.fn()}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Financials' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog', { name: 'Financial Management' })).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    // AnimatePresence keeps the card mounted through its exit animation.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });
});
