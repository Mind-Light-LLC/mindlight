/**
 * Live Phil NDJSON streaming hook for the Side Portal draft stage.
 * Streams progress step labels and token deltas into the editor, and falls back
 * calmly to verified gift citations if streaming fails, times out, or abstains.
 * No em dashes.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPhilChatNdjsonStream } from '@api/domains/intelligence/philChatNdjsonStream';
import { friendlyToolLabel } from '../hooks/philLiveToolStepLabels';
import { cleanPortalDisplayTitle } from './sidePortalModel';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

export const FALLBACK_DRAFT_STATUS_NOTE = 'Grounded draft prepared from recorded gift history';

export type SidePortalToneAdjustment = 'warmer' | 'shorter' | 'impact';

const TONE_INSTRUCTIONS: Record<SidePortalToneAdjustment, string> = {
  warmer:
    'Make the tone warmer and more personal while staying strictly grounded in verified gift records.',
  shorter: 'Make this shorter and tighter (3 to 4 sentences) while preserving verified facts.',
  impact:
    'Add one concise, grounded sentence connecting their generosity to active program outcomes.',
};

interface StreamProgressInput {
  type: string;
  payload: Record<string, unknown>;
}

export function formatSidePortalStreamStepLabel(frame: StreamProgressInput): string {
  const { payload } = frame;
  for (const key of ['label', 'text', 'reasoning', 'title', 'message']) {
    const val = payload[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return cleanPortalDisplayTitle(val);
    }
  }
  if (typeof payload.toolName === 'string' && payload.toolName.trim().length > 0) {
    return `Phil is ${friendlyToolLabel(payload.toolName).toLowerCase()}...`;
  }
  if (typeof payload.phase === 'string' && payload.phase.trim().length > 0) {
    return `Phil is ${cleanPortalDisplayTitle(payload.phase).toLowerCase()}...`;
  }
  return 'Phil is reading donor giving history...';
}

function extractEnvelopeCitations(envelope: Record<string, unknown>): string[] {
  const out: string[] = [];
  const msg =
    envelope.message && typeof envelope.message === 'object' && !Array.isArray(envelope.message)
      ? (envelope.message as Record<string, unknown>)
      : null;
  const evidence =
    msg?.evidence && typeof msg.evidence === 'object' && !Array.isArray(msg.evidence)
      ? (msg.evidence as Record<string, unknown>)
      : null;

  const pools: unknown[] = [msg?.citations, evidence?.citations, envelope.citations];
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    for (const item of pool) {
      if (typeof item === 'string') {
        const cleaned = cleanPortalDisplayTitle(item);
        if (cleaned) out.push(cleaned);
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const candidate = rec.label ?? rec.title ?? rec.snippet ?? rec.kind;
        if (typeof candidate === 'string') {
          const cleaned = cleanPortalDisplayTitle(candidate);
          if (cleaned) out.push(cleaned);
        }
      }
    }
  }
  return out;
}

export interface UseSidePortalLiveStreamOptions {
  nonprofitId: string;
  draft: SidePortalLiveDraftPayload | null;
  onDelta: (partialBody: string) => void;
  onComplete: (finalBody: string, mergedCitations: string[], usedFallback: boolean) => void;
}

export interface UseSidePortalLiveStreamResult {
  isStreaming: boolean;
  stepLabel: string | null;
  statusNote: string | null;
  redraftWithPhil: (tone?: SidePortalToneAdjustment) => void;
  editWithPhil: (instruction: string, currentBody: string) => void;
}

export function useSidePortalLiveStream({
  nonprofitId,
  draft,
  onDelta,
  onComplete,
}: UseSidePortalLiveStreamOptions): UseSidePortalLiveStreamResult {
  const [isStreaming, setIsStreaming] = useState(false);
  const [stepLabel, setStepLabel] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const completedAutoIdRef = useRef<string | null>(null);
  const initialBodyPresentByIdRef = useRef<Record<string, boolean>>({});
  const latestCallbacksRef = useRef({ onDelta, onComplete, draft });
  latestCallbacksRef.current = { onDelta, onComplete, draft };

  if (draft && !(draft.id in initialBodyPresentByIdRef.current)) {
    initialBodyPresentByIdRef.current[draft.id] =
      typeof draft.initialBody === 'string' && draft.initialBody.trim().length > 0;
  }

  const runStream = useCallback(
    async (
      promptToSend: string,
      isAutoMountRun: boolean,
      targetDraft: SidePortalLiveDraftPayload,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsStreaming(true);
      setStatusNote(null);
      setStepLabel('Phil is reading donor giving history...');

      const applyFallback = () => {
        if (controller.signal.aborted) return;
        if (isAutoMountRun) completedAutoIdRef.current = targetDraft.id;
        const current = latestCallbacksRef.current.draft ?? targetDraft;
        latestCallbacksRef.current.onComplete(current.fallbackBody, current.citations, true);
        setStatusNote(FALLBACK_DRAFT_STATUS_NOTE);
        setStepLabel(null);
        setIsStreaming(false);
      };

      if (!nonprofitId.trim()) {
        applyFallback();
        return;
      }

      let accumulated = '';
      const rawDomain = (targetDraft.domainLabel ?? 'Donors').toLowerCase();
      const pageContext = rawDomain.includes('financ')
        ? 'financials'
        : rawDomain.includes('grant')
          ? 'grants'
          : rawDomain.includes('program')
            ? 'programs'
            : rawDomain.includes('campaign')
              ? 'campaigns'
              : rawDomain.includes('event')
                ? 'events'
                : 'donors';
      try {
        const envelope = await fetchPhilChatNdjsonStream(
          {
            nonprofitId,
            prompt: promptToSend,
            pageContext,
          },
          {
            abortSignal: controller.signal,
            onProgressFrame: (frame) => {
              if (controller.signal.aborted) return;
              setStepLabel(formatSidePortalStreamStepLabel(frame));
            },
            onModelDelta: (delta) => {
              if (controller.signal.aborted) return;
              setStepLabel('Phil is writing...');
              accumulated += delta;
              latestCallbacksRef.current.onDelta(accumulated);
            },
          },
        );

        if (controller.signal.aborted) return;

        const status = typeof envelope?.status === 'string' ? envelope.status : '';
        const msgObj =
          envelope?.message && typeof envelope.message === 'object'
            ? (envelope.message as Record<string, unknown>)
            : null;
        const verifiedText = typeof msgObj?.text === 'string' ? msgObj.text.trim() : '';

        if (status === 'completed' && verifiedText.length > 0) {
          if (isAutoMountRun) completedAutoIdRef.current = targetDraft.id;
          const current = latestCallbacksRef.current.draft ?? targetDraft;
          const mergedCitations = Array.from(
            new Set([...current.citations, ...extractEnvelopeCitations(envelope)]),
          );
          latestCallbacksRef.current.onComplete(verifiedText, mergedCitations, false);
          setStatusNote(null);
          setStepLabel(null);
          setIsStreaming(false);
        } else {
          applyFallback();
        }
      } catch {
        applyFallback();
      }
    },
    [nonprofitId],
  );

  const draftId = draft?.id ?? null;
  const autoStream = draft?.autoStream ?? false;

  useEffect(() => {
    setStatusNote(null);
    setStepLabel(null);
    const current = latestCallbacksRef.current.draft;
    if (!current || !draftId) {
      setIsStreaming(false);
      return undefined;
    }
    const hadInitialBody = initialBodyPresentByIdRef.current[draftId] === true;
    if (!autoStream || hadInitialBody || completedAutoIdRef.current === draftId) {
      setIsStreaming(false);
      return undefined;
    }
    void runStream(current.prompt, true, current);
    return () => {
      abortRef.current?.abort();
    };
  }, [draftId, autoStream, runStream]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const redraftWithPhil = useCallback(
    (tone?: SidePortalToneAdjustment) => {
      const current = latestCallbacksRef.current.draft;
      if (!current) return;
      const prompt = tone
        ? `${current.prompt}\n\nRevision note: ${TONE_INSTRUCTIONS[tone]}`
        : current.prompt;
      void runStream(prompt, false, current);
    },
    [runStream],
  );

  const editWithPhil = useCallback(
    (instruction: string, currentBody: string) => {
      const target = latestCallbacksRef.current.draft;
      if (!target || !instruction.trim()) return;
      const prompt = [
        `Update the following ${target.title} draft based on this instruction: "${instruction.trim()}".`,
        'Return only the updated document text, keeping all verified figures grounded.',
        '',
        'Current draft:',
        currentBody,
      ].join('\n');
      void runStream(prompt, false, target);
    },
    [runStream],
  );

  return { isStreaming, stepLabel, statusNote, redraftWithPhil, editWithPhil };
}
