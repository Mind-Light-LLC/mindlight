/**
 * useMessageQueue — Serializes all Phil interactions so only one message
 * is processed at a time.  Prevents the "Should have a queue" React error
 * that occurs when multiple concurrent state updates race against each other
 * and also prevents overloading the backend with parallel requests.
 *
 * Tasks receive an AbortSignal that fires when the hook unmounts so long-lived
 * work (e.g. Supabase Realtime) can clean up.
 *
 * Usage:
 *   const { enqueue, isProcessing, queueLength } = useMessageQueue();
 *   enqueue(async (signal) => executeSend({ ..., abortSignal: signal }));
 */
import { useState, useRef, useCallback, useEffect } from 'react';

export type MessageQueueTask = (abortSignal: AbortSignal) => Promise<void>;

export const useMessageQueue = () => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [queueLength, setQueueLength] = useState(0);
  const queueRef = useRef<MessageQueueTask[]>([]);
  const processingRef = useRef(false);
  const mountAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    mountAbortRef.current = ac;
    return () => {
      ac.abort();
      mountAbortRef.current = null;
    };
  }, []);

  const processNext = useCallback(async () => {
    if (processingRef.current) return;
    if (queueRef.current.length === 0) {
      setIsProcessing(false);
      setQueueLength(0);
      return;
    }

    processingRef.current = true;
    setIsProcessing(true);

    const task = queueRef.current.shift();
    setQueueLength(queueRef.current.length);

    const mountSignal = mountAbortRef.current?.signal;

    try {
      if (task) {
        await task(mountSignal ?? new AbortController().signal);
      }
    } catch (err) {
      console.error('[MessageQueue] Task failed:', err);
    } finally {
      processingRef.current = false;
      processNext();
    }
  }, []);

  const enqueue = useCallback(
    (asyncFn: MessageQueueTask) => {
      queueRef.current.push(asyncFn);
      setQueueLength(queueRef.current.length);
      processNext();
    },
    [processNext],
  );

  const clearQueue = useCallback(() => {
    queueRef.current = [];
    setQueueLength(0);
  }, []);

  return { enqueue, clearQueue, isProcessing, queueLength };
};
