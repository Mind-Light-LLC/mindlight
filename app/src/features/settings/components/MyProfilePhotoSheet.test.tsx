import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { MyProfilePhotoSheet } from './MyProfilePhotoSheet';

/** The profile photo sheet on the Modal contract (D1.1b). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderSheet(overrides: Partial<React.ComponentProps<typeof MyProfilePhotoSheet>> = {}) {
  const onClose = vi.fn();
  const utils = render(
    <MyProfilePhotoSheet
      open
      onClose={onClose}
      avatarUrl=""
      saving={false}
      onPickFile={vi.fn()}
      onRemovePhoto={vi.fn()}
      {...overrides}
    />,
  );
  return { ...utils, onClose };
}

describe('MyProfilePhotoSheet contract', () => {
  it('renders nothing while closed', () => {
    renderSheet({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = renderSheet();
    const dialog = screen.getByRole('dialog', { name: 'Profile photo' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onClose } = renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    renderSheet({ avatarUrl: 'https://example.org/a.png' });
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
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Change photo
          </button>
          <MyProfilePhotoSheet
            open={open}
            onClose={() => setOpen(false)}
            avatarUrl=""
            saving={false}
            onPickFile={vi.fn()}
            onRemovePhoto={vi.fn()}
          />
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

  it('renders an img preview for stored avatarUrl or previewSrc and toggles Replace/Remove controls accurately', () => {
    const { rerender } = renderSheet({
      avatarUrl: '   ',
      previewSrc: 'https://api.dicebear.com/9.x/initials/svg?seed=MO',
    });
    const dialog = screen.getByRole('dialog', { name: 'Profile photo' });
    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      'https://api.dicebear.com/9.x/initials/svg?seed=MO',
    );
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();

    rerender(
      <MyProfilePhotoSheet
        open
        onClose={vi.fn()}
        avatarUrl="https://cdn.example/avatar.webp?v=9"
        saving={false}
        onPickFile={vi.fn()}
        onRemovePhoto={vi.fn()}
      />,
    );
    const storedImg = screen.getByRole('dialog', { name: 'Profile photo' }).querySelector('img');
    expect(storedImg).toHaveAttribute('src', 'https://cdn.example/avatar.webp?v=9');
    expect(screen.getByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove photo' })).toBeInTheDocument();

    fireEvent.error(storedImg!);
    expect(screen.getByRole('dialog', { name: 'Profile photo' }).querySelector('img')).toBeNull();
  });
});
