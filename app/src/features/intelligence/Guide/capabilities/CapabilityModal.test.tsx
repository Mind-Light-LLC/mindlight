import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import CapabilityModal from './CapabilityModal';
import type { GuideCapability } from './types';

/** The guide walkthrough on the Modal contract (D1.1c). */

const capability: GuideCapability = {
  id: 'grant-draft',
  workspace: 'grants',
  title: 'Draft a proposal',
  status: 'available',
  icon: 'FaCode',
  summary: 'A first draft.',
  detail: 'Phil structures the narrative.',
  how: ['Pick a grant', 'Ask Phil to draft'],
  window: 'Grant draft',
};

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(over: Partial<React.ComponentProps<typeof CapabilityModal>> = {}) {
  const onClose = vi.fn();
  const onPrev = vi.fn();
  const onNext = vi.fn();
  const utils = render(
    <CapabilityModal
      capability={capability}
      tabLabel="Grants"
      accent="#D4AF37"
      position={2}
      total={3}
      onClose={onClose}
      onPrev={onPrev}
      onNext={onNext}
      {...over}
    />,
  );
  return { ...utils, onClose, onPrev, onNext };
}

describe('CapabilityModal contract', () => {
  it('is a labelled modal dialog that takes focus and locks the page scroll', () => {
    renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Draft a proposal' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('closes on Escape and pages on the arrow keys', () => {
    const { onClose, onPrev, onNext } = renderModal();
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(onPrev).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(onNext).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not page past either end', () => {
    const { onPrev, onNext } = renderModal({ position: 1, total: 1 });
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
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

  it('releases the scroll lock on unmount', () => {
    const { unmount } = renderModal();
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).not.toBe('hidden');
  });
});
