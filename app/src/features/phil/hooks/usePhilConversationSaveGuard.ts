/**
 * usePhilConversationSaveGuard: makes a failed Phil conversation save visible.
 *
 * Before this existed every caller fired the save and dropped the promise, so a
 * refused or offline save left the person believing the thread was kept when it
 * was not. The guard owns the outcome instead: it retries once after a short
 * delay, and when the retry also fails it records a failure the chat shows
 * ("This conversation was not saved.") with a Retry action, and reports it to
 * monitoring with ids and an error kind only, never message content.
 *
 * Saves are full snapshots of the thread, so only the most recent save for a
 * conversation decides its state: an older save that fails after a newer one
 * succeeded is not a loss, and a later success clears an earlier failure.
 *
 * A superseded save must not just discard its outcome, it must not *commit* its
 * (now-stale) snapshot either. The server write is a blind last-write-wins
 * upsert of the full messages snapshot with no revision guard, so an older save
 * whose write lands after a newer one silently reverts the newer data. To make
 * that impossible, every write attempt is gated on the save still being the
 * latest for its conversation: the moment a newer save starts, any older save
 * stops issuing writes (its in-flight retry attempt is skipped) and yields the
 * outcome to the newer save, so it can neither commit a stale snapshot nor
 * falsely clear a real failure with a phantom success.
 */
import { useCallback, useRef, useState } from 'react';
import { reportPhilOperationalIssue } from '@lib/monitoring';

export type PhilSaveResult = { error: Error | null };

export type PhilPersistMessagesFn = (
  messages: unknown[],
  conversationId: string | null,
  title: string | null,
  options?: Record<string, unknown>,
) => Promise<PhilSaveResult>;

export type PhilConversationSaveFailure = { conversationId: string };

export const PHIL_CONVERSATION_SAVE_RETRY_DELAY_MS = 1500;

type SaveErrorKind = 'auth' | 'network' | 'refused';

/** Coarse, content-free classification for the monitoring report. */
export function classifyPhilSaveError(error: Error): SaveErrorKind {
  const text = error.message || '';
  if (/not signed in|jwt|auth/i.test(text)) return 'auth';
  if (/fetch|network|timeout|offline/i.test(text)) return 'network';
  return 'refused';
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** Runs a save, and on failure waits once and tries again. */
export async function saveWithOneRetry(
  save: () => Promise<PhilSaveResult>,
  retryDelayMs: number,
): Promise<{ error: Error | null; attempts: number }> {
  const first = await save().catch((err: unknown) => ({
    error: err instanceof Error ? err : new Error('Save failed'),
  }));
  if (!first.error) return { error: null, attempts: 1 };
  await wait(retryDelayMs);
  const second = await save().catch((err: unknown) => ({
    error: err instanceof Error ? err : new Error('Save failed'),
  }));
  return { error: second.error, attempts: 2 };
}

type SaveArgs = Parameters<PhilPersistMessagesFn>;

export function usePhilConversationSaveGuard(
  rawPersist: PhilPersistMessagesFn,
  { retryDelayMs = PHIL_CONVERSATION_SAVE_RETRY_DELAY_MS }: { retryDelayMs?: number } = {},
) {
  const [saveFailure, setSaveFailure] = useState<PhilConversationSaveFailure | null>(null);
  const latestSeqByConversation = useRef(new Map<string, number>());
  const lastArgsByConversation = useRef(new Map<string, SaveArgs>());
  const seqRef = useRef(0);

  const persistMessages = useCallback<PhilPersistMessagesFn>(
    async (messages, conversationId, title, options) => {
      if (!conversationId) return rawPersist(messages, conversationId, title, options);
      const seq = ++seqRef.current;
      latestSeqByConversation.current.set(conversationId, seq);
      lastArgsByConversation.current.set(conversationId, [
        messages,
        conversationId,
        title,
        options,
      ]);
      const isStillLatest = () => latestSeqByConversation.current.get(conversationId) === seq;

      const result = await saveWithOneRetry(async () => {
        // A newer save for this conversation started while this one was in
        // flight (or waiting to retry). Its snapshot supersedes ours, so do
        // not commit our now-stale full snapshot to the last-write-wins
        // upsert. Skip the write; the newer save owns the state from here.
        if (!isStillLatest()) return { error: null };
        return rawPersist(messages, conversationId, title, options);
      }, retryDelayMs);
      // A newer save owns the conversation state now. Discard this (superseded)
      // save's outcome without touching failure or monitoring state, so it can
      // neither falsely report success (clearing a real failure) nor double up
      // a failure the newer save will report itself.
      if (!isStillLatest()) return { error: result.error };

      if (result.error) {
        reportPhilOperationalIssue('phil_conversation_save_failed', {
          conversationId,
          attempts: result.attempts,
          errorKind: classifyPhilSaveError(result.error),
        });
        setSaveFailure({ conversationId });
        return { error: result.error };
      }
      setSaveFailure((prev) => (prev?.conversationId === conversationId ? null : prev));
      return { error: null };
    },
    [rawPersist, retryDelayMs],
  );

  const retryConversationSave = useCallback(async (): Promise<PhilSaveResult> => {
    const failedId = saveFailure?.conversationId;
    if (!failedId) return { error: null };
    // Re-save the *current* snapshot, not the failure-time snapshot:
    // lastArgsByConversation is updated on every persistMessages call, so when a
    // newer save has already started this is its (newer) snapshot. Routing the
    // replay through persistMessages assigns a fresh seq, so the retry can no
    // longer overwrite a save that started later, and the staleness gate above
    // suppresses it if a newer save starts during its own in-flight window.
    const args = lastArgsByConversation.current.get(failedId);
    if (!args) return { error: null };
    setSaveFailure(null);
    return persistMessages(...args);
  }, [persistMessages, saveFailure]);

  return { persistMessages, saveFailure, retryConversationSave };
}
