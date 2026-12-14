import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { PROGRAM_TEMPLATES } from './catalog';
import { TemplateDetailPanel } from './TemplateDetailPanel';

vi.mock('./TemplateSurfacePreview', () => ({
  TemplateSurfacePreview: () => <div data-testid="surface-preview" />,
}));

/** The template preview on the Modal contract (D1.1b). */

const template = PROGRAM_TEMPLATES[0];

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderPanel(onClose = vi.fn(), onUse = vi.fn()) {
  const utils = render(<TemplateDetailPanel template={template} onClose={onClose} onUse={onUse} />);
  return { ...utils, onClose, onUse };
}

describe('TemplateDetailPanel contract', () => {
  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = renderPanel();
    const dialog = screen.getByRole('dialog', { name: `${template.title} template` });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape without using the template', () => {
    const { onClose, onUse } = renderPanel();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onUse).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the dialog', () => {
    renderPanel();
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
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
            Preview template
          </button>
          {open ? (
            <TemplateDetailPanel
              template={template}
              onClose={() => setOpen(false)}
              onUse={vi.fn()}
            />
          ) : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Preview template' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toHaveFocus();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
