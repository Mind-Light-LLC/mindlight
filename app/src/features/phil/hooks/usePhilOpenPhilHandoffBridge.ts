import { useEffect, type MutableRefObject, type SetStateAction } from 'react';
import type { PhilPendingHandoff } from './philHandoff';
import { hasPhilFileHandoff, takePhilFileHandoff } from './philFileHandoff';

type HandleSendFn = (opts?: {
  promptOverride?: string;
  modeKey?: string | null;
  attachmentOverride?: File | null;
}) => void;

/**
 * First dashboard visit: sessionStorage handoff sets `submitImmediately` on the pending ref; bootstrap
 * prefills input. This effect performs the initial send once bootstrap completes.
 * Return visits while Phil stays mounted: `open-phil` events apply detail directly (bootstrap does not re-run).
 *
 * A file picked on the Phil bar waits in `philFileHandoff`. With a prompt it rides
 * that first send as the attachment, through the same `handleSend`. With no
 * prompt it is staged in the composer once bootstrap completes, and nothing sends.
 */
export function usePhilOpenPhilHandoffBridge({
  philBootstrapComplete,
  pendingPhilHandoffRef,
  inputRef,
  handleSend,
  setLastDomain,
  setSkipPhilTabDraftRestore,
  wrappedSetInput,
  setAttachment,
}: {
  philBootstrapComplete: boolean;
  pendingPhilHandoffRef: MutableRefObject<PhilPendingHandoff | null>;
  inputRef: MutableRefObject<string>;
  handleSend: HandleSendFn;
  setLastDomain: (v: SetStateAction<string | null>) => void;
  setSkipPhilTabDraftRestore: (v: boolean) => void;
  wrappedSetInput: (u: SetStateAction<string>) => void;
  /** Stages a file from the Phil bar in the composer without sending. */
  setAttachment?: (file: File | null) => void;
}) {
  useEffect(() => {
    const ph = pendingPhilHandoffRef.current;
    if (!ph?.submitImmediately) {
      if (philBootstrapComplete && setAttachment && hasPhilFileHandoff()) {
        setAttachment(takePhilFileHandoff());
      }
      return;
    }
    const prompt = (typeof ph.prompt === 'string' ? ph.prompt : inputRef.current).trim();
    if (!prompt) return;
    pendingPhilHandoffRef.current = {
      sourceContext: ph.sourceContext,
      submitImmediately: false,
    };
    const file = takePhilFileHandoff();
    handleSend({
      promptOverride: prompt,
      modeKey: ph.modeKey ?? undefined,
      ...(file ? { attachmentOverride: file } : {}),
    });
  }, [philBootstrapComplete, handleSend, inputRef, pendingPhilHandoffRef, setAttachment]);

  useEffect(() => {
    const applyOpenPhilDetail = (detail: Record<string, unknown>) => {
      const promptRaw = detail.prompt;
      const prompt = typeof promptRaw === 'string' ? promptRaw.trim() : '';
      const modeKey = typeof detail.modeKey === 'string' ? detail.modeKey : null;
      const sourceContext =
        detail.sourceContext && typeof detail.sourceContext === 'object'
          ? (detail.sourceContext as Record<string, unknown>)
          : null;
      const submitImmediately = detail.submitImmediately === true;

      if (!prompt && !sourceContext && !modeKey) return;

      if (modeKey) setLastDomain(modeKey);
      setSkipPhilTabDraftRestore(Boolean(prompt) || Boolean(sourceContext) || submitImmediately);

      if (sourceContext || submitImmediately) {
        pendingPhilHandoffRef.current = {
          prompt: prompt || null,
          modeKey,
          sourceContext,
          submitImmediately,
        };
      }

      if (prompt && !submitImmediately) {
        wrappedSetInput(prompt);
      }

      if (!submitImmediately || !prompt) return;

      const pending = pendingPhilHandoffRef.current;
      pendingPhilHandoffRef.current = pending
        ? {
            sourceContext: pending.sourceContext,
            submitImmediately: false,
          }
        : null;

      handleSend({
        promptOverride: prompt,
        modeKey: modeKey ?? undefined,
      });
    };

    const onOpenPhil = (e: Event) => {
      applyOpenPhilDetail(((e as CustomEvent<Record<string, unknown>>).detail || {}) ?? {});
    };

    window.addEventListener('open-phil', onOpenPhil);
    return () => window.removeEventListener('open-phil', onOpenPhil);
  }, [
    philBootstrapComplete,
    handleSend,
    wrappedSetInput,
    setLastDomain,
    pendingPhilHandoffRef,
    setSkipPhilTabDraftRestore,
  ]);
}
