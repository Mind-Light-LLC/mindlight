import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { PhilNdjsonProgressFrame } from '../../../../api/domains/intelligence/philNdjsonFrames';
import type { PhilTurnBeatItem } from '../../components/phil-chat-messages/PhilTurnBeats';
import type { PhilTurnLiveStatus, PhilStreamHandlers } from '../../runtime/assistantSession';
import type { PhilMessage } from '../../types';
import { EMPTY_PHIL_LIVE_ACTIVITY, reducePhilLiveActivityFrame } from '../philLiveActivity';
import { reduceLiveToolStepFrame, type PhilLiveToolStep } from '../philLiveToolSteps';

function normalizeLiveStatusReason(
  reason: PhilTurnLiveStatus['reason'],
): 'starting_up' | 'still_working' | 'retrying' {
  if (reason === 'starting_up' || reason === 'retrying') return reason;
  return 'still_working';
}

function parseStreamBeatPayload(
  payload: Record<string, unknown> | null | undefined,
  fallbackIndex: number,
): PhilTurnBeatItem | null {
  if (!payload) return null;
  const rawText = typeof payload.text === 'string' ? payload.text : '';
  if (rawText.trim().length === 0) return null;
  const index =
    typeof payload.index === 'number' && Number.isFinite(payload.index)
      ? payload.index
      : fallbackIndex;
  const workItemId: string | null | undefined =
    typeof payload.workItemId === 'string'
      ? payload.workItemId
      : payload.workItemId === null
        ? null
        : undefined;
  return {
    index,
    ...(typeof payload.kind === 'string' ? { kind: payload.kind } : {}),
    text: rawText,
    ...(Array.isArray(payload.blocks) ? { blocks: payload.blocks as readonly unknown[] } : {}),
    ...(Array.isArray(payload.citations)
      ? { citations: payload.citations as readonly unknown[] }
      : {}),
    ...(typeof payload.expects === 'string' ? { expects: payload.expects } : {}),
    ...(workItemId !== undefined ? { workItemId } : {}),
  };
}

function appendStreamBeat(
  current: readonly PhilTurnBeatItem[],
  payload: Record<string, unknown> | null | undefined,
): readonly PhilTurnBeatItem[] {
  const nextBeat = parseStreamBeatPayload(payload, current.length);
  if (!nextBeat) return current;
  const hasExplicitIndex =
    payload !== null &&
    payload !== undefined &&
    typeof payload.index === 'number' &&
    Number.isFinite(payload.index);
  const normalizedText = nextBeat.text.trim();
  const isDuplicate = current.some(
    (existing) =>
      (hasExplicitIndex && existing.index === nextBeat.index) ||
      existing.text.trim() === normalizedText,
  );
  if (isDuplicate) return current;
  return [...current, nextBeat];
}

interface RawStreamProgressFrame {
  type?: unknown;
  payload?: Record<string, unknown> | null;
}

/**
 * Build the stream relay callbacks that mutate only the in-flight provisional
 * row (`pm.streamingJobId === provisionalJobId`) or its preceding user message
 * (`reaction` frame) while a Phil turn streams.
 */
export function buildPhilStreamHandlers(
  provisionalJobId: string,
  setMessages: Dispatch<SetStateAction<PhilMessage[]>>,
  messagesRef?: MutableRefObject<PhilMessage[]>,
): PhilStreamHandlers {
  const applyUpdate = (updater: (prev: PhilMessage[]) => PhilMessage[]) => {
    setMessages((prev) => {
      const next = updater(prev);
      if (messagesRef && next !== prev) {
        messagesRef.current = next;
      }
      return next;
    });
  };

  const onModelDelta = (delta: string) => {
    if (!delta) return;
    applyUpdate((prev) =>
      prev.map((m) => {
        if (m.streamingJobId !== provisionalJobId) return m;
        if (m.contentProvisional) return { ...m, content: delta, contentProvisional: false };
        return { ...m, content: `${m.content ?? ''}${delta}` };
      }),
    );
  };

  const onProvisionalDelta = (delta: string, reset: boolean) => {
    applyUpdate((prev) =>
      prev.map((m) => {
        if (m.streamingJobId !== provisionalJobId) return m;
        const base = reset || !m.contentProvisional ? '' : (m.content ?? '');
        return { ...m, content: `${base}${delta}`, contentProvisional: true };
      }),
    );
  };

  const onProgressFrame = (frame: PhilNdjsonProgressFrame) => {
    const raw = frame as unknown as RawStreamProgressFrame;
    if (raw.type === 'reaction') {
      const emoji = typeof raw.payload?.emoji === 'string' ? raw.payload.emoji.trim() : '';
      if (!emoji) return;
      applyUpdate((prev) => {
        const streamIdx = prev.findIndex((m) => m.streamingJobId === provisionalJobId);
        if (streamIdx < 0) return prev;
        for (let i = streamIdx - 1; i >= 0; i -= 1) {
          if (prev[i]?.role === 'user') {
            if (prev[i].reactionEmoji === emoji) return prev;
            const next = [...prev];
            next[i] = { ...prev[i], reactionEmoji: emoji };
            return next;
          }
        }
        return prev;
      });
      return;
    }

    if (raw.type === 'ack') {
      const ackText = typeof raw.payload?.text === 'string' ? raw.payload.text.trim() : '';
      if (!ackText) return;
      applyUpdate((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (m.streamingJobId !== provisionalJobId) return m;
          if (m.ackText === ackText) return m;
          changed = true;
          return { ...m, ackText };
        });
        return changed ? next : prev;
      });
      return;
    }

    if (raw.type === 'beat') {
      applyUpdate((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (m.streamingJobId !== provisionalJobId) return m;
          const currentBeats: readonly PhilTurnBeatItem[] = Array.isArray(m.beats) ? m.beats : [];
          const nextBeats = appendStreamBeat(currentBeats, raw.payload);
          if (nextBeats === currentBeats) return m;
          changed = true;
          return { ...m, beats: nextBeats };
        });
        return changed ? next : prev;
      });
      return;
    }

    const isToolFrame = frame.type === 'tool_start' || frame.type === 'tool_end';
    const isActivityFrame = frame.type === 'phase_v1' || frame.type === 'eval_v1';
    if (!isToolFrame && !isActivityFrame) return;
    applyUpdate((prev) =>
      prev.map((m) => {
        if (m.streamingJobId !== provisionalJobId) return m;
        if (isActivityFrame) {
          const current = m.liveActivity ?? EMPTY_PHIL_LIVE_ACTIVITY;
          const next = reducePhilLiveActivityFrame(current, frame);
          return next === current ? m : { ...m, liveActivity: next };
        }
        const current: PhilLiveToolStep[] = Array.isArray(m.liveToolSteps) ? m.liveToolSteps : [];
        const next = reduceLiveToolStepFrame(current, frame);
        return next === current ? m : { ...m, liveToolSteps: next };
      }),
    );
  };

  const onTurnStatus = (status: PhilTurnLiveStatus) => {
    const nextReason = normalizeLiveStatusReason(status.reason);
    applyUpdate((prev) =>
      prev.map((m) => {
        if (m.streamingJobId !== provisionalJobId) return m;
        if (m.liveStatus === nextReason) return m;
        return { ...m, liveStatus: nextReason };
      }),
    );
  };

  return {
    onModelDelta,
    onProvisionalDelta,
    onProgressFrame,
    onTurnStatus,
  };
}
