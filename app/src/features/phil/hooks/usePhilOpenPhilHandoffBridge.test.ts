import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MutableRefObject } from 'react';
import type { PhilPendingHandoff } from './philHandoff';
import { clearPhilFileHandoff, hasPhilFileHandoff, stagePhilFileHandoff } from './philFileHandoff';
import { usePhilOpenPhilHandoffBridge } from './usePhilOpenPhilHandoffBridge';

/**
 * The bar's first turn reaches Phil through this bridge (2026-11-16): the text
 * rides the sessionStorage handoff, a picked file waits in memory, and both go
 * out on the one governed `handleSend`. A file with no text is staged in the
 * composer and nothing sends.
 */

const receipt = () => new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' });

function setup(pending: PhilPendingHandoff | null, philBootstrapComplete = true) {
  const handleSend = vi.fn();
  const setAttachment = vi.fn();
  const pendingPhilHandoffRef: MutableRefObject<PhilPendingHandoff | null> = { current: pending };
  renderHook(() =>
    usePhilOpenPhilHandoffBridge({
      philBootstrapComplete,
      pendingPhilHandoffRef,
      inputRef: { current: '' },
      handleSend,
      setLastDomain: vi.fn(),
      setSkipPhilTabDraftRestore: vi.fn(),
      wrappedSetInput: vi.fn(),
      setAttachment,
    }),
  );
  return { handleSend, setAttachment, pendingPhilHandoffRef };
}

describe('usePhilOpenPhilHandoffBridge', () => {
  afterEach(() => clearPhilFileHandoff());

  it('sends the handed-off prompt with the bar file as its attachment', () => {
    const file = receipt();
    stagePhilFileHandoff(file);
    const { handleSend, setAttachment } = setup({
      prompt: 'Log this gift',
      sourceContext: null,
      submitImmediately: true,
    });
    expect(handleSend).toHaveBeenCalledWith({
      promptOverride: 'Log this gift',
      modeKey: undefined,
      attachmentOverride: file,
    });
    expect(setAttachment).not.toHaveBeenCalled();
    expect(hasPhilFileHandoff()).toBe(false);
  });

  it('sends a prompt with no file exactly as before', () => {
    const { handleSend } = setup({
      prompt: 'Which grants close?',
      sourceContext: null,
      submitImmediately: true,
    });
    expect(handleSend).toHaveBeenCalledWith({
      promptOverride: 'Which grants close?',
      modeKey: undefined,
    });
  });

  it('stages a file with no prompt in the composer and sends nothing', () => {
    const file = receipt();
    stagePhilFileHandoff(file);
    const { handleSend, setAttachment } = setup(null);
    expect(setAttachment).toHaveBeenCalledWith(file);
    expect(handleSend).not.toHaveBeenCalled();
  });

  it('waits for bootstrap before staging the file', () => {
    stagePhilFileHandoff(receipt());
    const { setAttachment } = setup(null, false);
    expect(setAttachment).not.toHaveBeenCalled();
    expect(hasPhilFileHandoff()).toBe(true);
  });
});
