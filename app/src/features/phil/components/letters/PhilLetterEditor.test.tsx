import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import type { PhilLetterModel } from './letterModel';

// TipTap needs a real DOM selection API jsdom does not provide; the editor
// resolving to null exercises the "Preparing the editor" branch, which is all
// the contract needs.
vi.mock('@tiptap/react', () => ({ useEditor: () => null, EditorContent: () => null }));
vi.mock('@tiptap/starter-kit', () => ({ default: {} }));
vi.mock('./exportLetterPdf', () => ({ exportLetterPdf: vi.fn(() => true) }));

const execute = vi.fn(async () => ({ success: true, data: null, message: 'ok' }));
vi.mock('@api', () => ({
  assistantActions: { execute: (...args: unknown[]) => execute(...args) },
}));

import { PhilLetterEditor } from './PhilLetterEditor';

/** The letter editor on the Modal contract (D1.1c), plus its governed send. */

const letter = {
  title: 'Thank you letter',
  bodyHtml: '<p>Dear friend</p>',
  bodyMarkdown: 'Dear {{first_name}}, thank you.',
} as PhilLetterModel;

beforeEach(() => {
  resetOverlayRuntime();
  execute.mockClear();
});
afterEach(() => resetOverlayRuntime());

function renderEditor(onClose = vi.fn()) {
  const utils = render(<PhilLetterEditor letter={letter} onClose={onClose} nonprofitId="np-1" />);
  return { ...utils, onClose };
}

/** Open the send panel and switch it to the pasted-list door. */
function openList(container: HTMLElement, value: string) {
  fireEvent.click(screen.getByRole('button', { name: /Send this letter/ }));
  fireEvent.click(screen.getByRole('button', { name: /A list of people/ }));
  const textarea = container.ownerDocument.querySelector('textarea') as HTMLTextAreaElement;
  fireEvent.change(textarea, { target: { value } });
}

describe('PhilLetterEditor contract', () => {
  it('is a labelled modal dialog portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderEditor();
    const dialog = screen.getByRole('dialog', { name: 'Edit Thank you letter' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('button', { name: 'Close editor' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('closes on Escape when there are no edits', () => {
    const { onClose } = renderEditor();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    renderEditor();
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

  it('returns focus to the opener and releases the scroll lock on close', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Edit letter
          </button>
          {open ? <PhilLetterEditor letter={letter} onClose={() => setOpen(false)} /> : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Edit letter' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).not.toBe('hidden');
  });
});

describe('the governed send', () => {
  it('offers a send door on the letter, which the old flagged popover never did', () => {
    renderEditor();
    expect(screen.getByRole('button', { name: /Send this letter/ })).toBeInTheDocument();
  });

  it('seeds the subject from the letter title and will not queue without an address', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /Send this letter/ }));
    expect(screen.getByPlaceholderText('Thank you, {{first_name}}')).toHaveValue(
      'Thank you letter',
    );
    expect(screen.getByRole('button', { name: /Queue for approval/ })).toBeDisabled();
    expect(screen.getByText('No one is on the list yet.')).toBeInTheDocument();
  });

  it('offers both doors: one person, or a pasted list', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /Send this letter/ }));
    expect(screen.getByRole('button', { name: /Just one person/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /A list of people/ })).toBeInTheDocument();
  });

  it('renders the single recipient as a readable draft with the fill-in resolved', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /Send this letter/ }));
    fireEvent.change(screen.getByPlaceholderText('ada@example.org'), {
      target: { value: 'ada@example.org' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ada Lovelace'), {
      target: { value: 'Ada Lovelace' },
    });
    expect(screen.getByText(/1 letter ready to queue/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByText('Dear Ada, thank you.')).toBeInTheDocument();
  });

  it('parses a pasted list, reports lines it could not read, and drafts one letter each', () => {
    const { container } = renderEditor();
    openList(
      container,
      'Ada Lovelace <ada@example.org>\nGrace Hopper, grace@example.org\nnot an address',
    );
    expect(screen.getByText(/2 people ready/)).toBeInTheDocument();
    expect(screen.getByText(/1 line could not be read and was left out/)).toBeInTheDocument();
    expect(screen.getByText(/2 letters ready to queue/)).toBeInTheDocument();
    expect(screen.getByText('ada@example.org')).toBeInTheDocument();
    expect(screen.getByText('grace@example.org')).toBeInTheDocument();
  });

  it('queues every kept recipient through mailer-send, personalised, with the org id', async () => {
    const { container } = renderEditor();
    openList(container, 'Ada Lovelace <ada@example.org>\nGrace Hopper, grace@example.org');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Queue for approval/ }));
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0][0]).toBe('mailer-send');
    // Load-bearing: send-email builds its consent guard only when the org id is
    // present, which is why this path is not `letter-send`.
    expect(execute.mock.calls[0][2]).toBe('np-1');
    const payload = execute.mock.calls[0][1] as { messages: { to: string; body: string }[] };
    expect(payload.messages.map((m) => m.to)).toEqual(['ada@example.org', 'grace@example.org']);
    // Rendered before review, one copy per person, so what was on screen is what
    // the handler sends.
    expect(payload.messages[0].body).toBe('Dear Ada, thank you.');
    expect(payload.messages[1].body).toBe('Dear Grace, thank you.');
  });

  it('leaves out anyone unchecked in the draft list', async () => {
    const { container } = renderEditor();
    openList(container, 'Ada Lovelace <ada@example.org>\nGrace Hopper, grace@example.org');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Grace Hopper' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Queue for approval/ }));
    });

    const payload = execute.mock.calls[0][1] as { messages: { to: string }[] };
    expect(payload.messages.map((m) => m.to)).toEqual(['ada@example.org']);
  });

  it('says plainly that queuing is not sending', async () => {
    const { container } = renderEditor();
    openList(container, 'ada@example.org');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Queue for approval/ }));
    });
    expect(screen.getByText(/Queued for approval/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing has been sent yet/)).toBeInTheDocument();
  });
});
