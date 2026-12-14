import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PromptDialogProvider, usePromptDialog } from './PromptDialog';
import { resetOverlayRuntime } from './modal/overlayRuntime';

/** PromptDialog on the Modal contract (D1.1a). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function Trigger({ onResult }: { onResult: (value: string | null) => void }) {
  const promptDialog = usePromptDialog();
  return (
    <button
      type="button"
      onClick={() => {
        void promptDialog({ title: 'Insert link', placeholder: 'https://' }).then(onResult);
      }}
    >
      Raise prompt
    </button>
  );
}

function open() {
  const onResult = vi.fn();
  render(
    <PromptDialogProvider>
      <Trigger onResult={onResult} />
    </PromptDialogProvider>,
  );
  const trigger = screen.getByRole('button', { name: 'Raise prompt' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, onResult };
}

describe('PromptDialog contract', () => {
  it('renders a labelled modal dialog with focus in the field', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'Insert link' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByPlaceholderText('https://')).toHaveFocus();
  });

  it('cancels on Escape, resolving null', async () => {
    const { onResult } = open();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(null));
  });

  it('keeps Tab inside the dialog', () => {
    open();
    const input = screen.getByPlaceholderText('https://');
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(input).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(input).toHaveFocus();
    cancel.focus();
    expect(cancel).toHaveFocus();
  });

  it('resolves the typed value and returns focus to the opener', async () => {
    const { trigger, onResult } = open();
    fireEvent.change(screen.getByPlaceholderText('https://'), {
      target: { value: 'https://mindlight.studio' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith('https://mindlight.studio'));
    expect(trigger).toHaveFocus();
  });
});
