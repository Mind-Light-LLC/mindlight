import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ImageCropModal from './ImageCropModal';
import { zIndex } from '@styles/tokens';
import { resetOverlayRuntime } from './modal/overlayRuntime';

/**
 * The crop dialog on the Modal contract (D1.1a). The crop maths lives in
 * `useCircularImageCrop` and needs a canvas jsdom does not have, so it is
 * doubled here; these prove the dialog shell, not the pixels.
 */

vi.mock('./useCircularImageCrop', async () => {
  const actual =
    await vi.importActual<typeof import('./useCircularImageCrop')>('./useCircularImageCrop');
  return {
    ...actual,
    useCircularImageCrop: () => ({
      canvasRef: { current: null },
      containerRef: { current: null },
      zoom: 1,
      setZoom: vi.fn(),
      dragging: false,
      saving: false,
      handlePointerDown: vi.fn(),
      handlePointerMove: vi.fn(),
      handlePointerUp: vi.fn(),
      handleWheel: vi.fn(),
      handleReset: vi.fn(),
      handleCrop: vi.fn(),
    }),
  };
});

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

const file = new File(['x'], 'avatar.png', { type: 'image/png' });

describe('ImageCropModal contract', () => {
  it('renders nothing without a file', () => {
    render(<ImageCropModal file={null} onCrop={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = render(
      <div style={{ position: 'relative', zIndex: 1 }}>
        <ImageCropModal file={file} onCrop={vi.fn()} onClose={vi.fn()} title="Adjust photo" />
      </div>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Adjust photo' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    // Out of the Settings column's stacking context, where its z-index used
    // to be trapped.
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<ImageCropModal file={file} onCrop={vi.fn()} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    render(<ImageCropModal file={file} onCrop={vi.fn()} onClose={vi.fn()} />);
    const apply = screen.getByRole('button', { name: /Apply/ });
    apply.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    // Wrapped to the first control: the close button in the header.
    expect(document.activeElement).not.toBe(apply);
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('returns focus to the opener on close', async () => {
    function Host() {
      const [current, setCurrent] = React.useState<File | null>(null);
      return (
        <>
          <button type="button" onClick={() => setCurrent(file)}>
            Change photo
          </button>
          <ImageCropModal file={current} onCrop={vi.fn()} onClose={() => setCurrent(null)} />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Change photo' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toHaveFocus();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(opener).toHaveFocus();
  });
});
