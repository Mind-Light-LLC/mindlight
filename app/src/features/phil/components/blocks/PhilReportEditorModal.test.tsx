import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhilReportEditorModal } from './PhilReportEditorModal';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { zIndex } from '@styles/tokens';

function renderModal(overrides: Partial<React.ComponentProps<typeof PhilReportEditorModal>> = {}) {
  const props: React.ComponentProps<typeof PhilReportEditorModal> = {
    open: true,
    initialTitle: 'Q3 report',
    initialBody: '## Summary\n**Revenue** grew.',
    draftTitle: 'Q3 report',
    draftBody: '## Summary\n**Revenue** grew.',
    downloadName: 'q3.md',
    onSave: vi.fn(),
    onDownload: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  return { ...render(<PhilReportEditorModal {...props} />), props };
}

const g = (s: string) => screen.getByTestId(`phil-report-editor-${s}`);

describe('PhilReportEditorModal', () => {
  beforeEach(() => {
    resetOverlayRuntime();
    document.body.style.overflow = '';
  });

  it('honors closed state and modal contract (portal, aria-modal, zIndex, scroll lock, Escape)', () => {
    const closed = renderModal({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    closed.unmount();

    const { props } = renderModal();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const backdrop = screen.getByTestId('modal-backdrop');
    expect(dialog.parentElement).toBe(backdrop.parentElement);
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(dialog.parentElement?.style.zIndex).toBe(String(zIndex.modal));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('switches Edit/sanitized Preview tabs with arrow keys, saves, downloads, resets, and closes', async () => {
    const user = userEvent.setup();
    const body = 'Safe <script>window.__xss = 1;</script>\n**Verified**';
    const { props } = renderModal({
      initialTitle: 'Edited',
      initialBody: body,
      draftTitle: 'Orig title',
      draftBody: 'Orig body',
    });

    expect(g('tab-edit')).toHaveAttribute('aria-selected', 'true');
    expect(g('tab-preview')).toHaveAttribute('aria-selected', 'false');
    await user.click(g('tab-preview'));
    expect(g('tab-preview')).toHaveAttribute('aria-selected', 'true');
    const preview = g('preview');
    expect(preview.querySelector('script')).toBeNull();
    expect(preview.innerHTML).not.toContain('__xss');
    expect(preview.querySelector('strong')).toHaveTextContent('Verified');

    g('tab-preview').focus();
    fireEvent.keyDown(g('tab-preview'), { key: 'ArrowLeft' });
    expect(g('tab-edit')).toHaveAttribute('aria-selected', 'true');

    const titleEl = g('title-input') as HTMLInputElement;
    const bodyEl = g('body-input') as HTMLTextAreaElement;
    await user.clear(titleEl);
    await user.type(titleEl, 'Board Final');
    await user.clear(bodyEl);
    await user.type(bodyEl, 'Updated body.');
    await user.click(g('download'));
    expect(props.onDownload).toHaveBeenCalledWith('Board Final', 'Updated body.');
    await user.click(g('save'));
    expect(props.onSave).toHaveBeenCalledWith({ title: 'Board Final', body: 'Updated body.' });
    await user.click(g('reset'));
    expect(titleEl.value).toBe('Orig title');
    expect(bodyEl.value).toBe('Orig body');
    await user.click(g('footer-close'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
