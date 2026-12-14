import { useCallback, useRef, useState } from 'react';
import { intelligenceApi } from '@api/domains/intelligence';
import {
  IDLE_CRISIS_STATE,
  isCrisisQueryEligible,
  parseCrisisEvent,
  parseCrisisResponders,
  resolveCrisisCamera,
  type CrisisAnswerState,
} from '../utils/crisisDiscovery';

/**
 * Crisis-aware discovery, request side.
 *
 * DELIBERATELY NOT DEBOUNCED-ON-TYPING, unlike `useSemanticMapSearch`. That hook fires as
 * the donor types because an embedding is cheap and the map should feel live. This one
 * spends a strong-tier model call with web tools, so it fires ONLY on an explicit ask: the
 * donor submits the question or taps the chip. Watching keystrokes here would spend a
 * resolution on every prefix of the sentence.
 *
 * NEVER throws and never leaves the map broken. Every failure path resolves to 'none',
 * which renders nothing and leaves keyword filtering and semantic search exactly as they
 * behave today.
 */
export function useCrisisDiscovery(): {
  state: CrisisAnswerState;
  ask: (query: string) => void;
  dismiss: () => void;
} {
  const [state, setState] = useState<CrisisAnswerState>(IDLE_CRISIS_STATE);

  // Guards an out-of-order response: a slow first question must not overwrite the answer
  // to a second one asked while it was still resolving.
  const requestSeqRef = useRef(0);

  const dismiss = useCallback(() => {
    requestSeqRef.current += 1;
    setState(IDLE_CRISIS_STATE);
  }, []);

  const ask = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!isCrisisQueryEligible(trimmed)) {
      requestSeqRef.current += 1;
      setState(IDLE_CRISIS_STATE);
      return;
    }

    const seq = ++requestSeqRef.current;
    setState({ status: 'loading', query: trimmed, event: null, responders: [], camera: null });

    // `@api` resolves with { data, error } and never rejects, so the error has to be
    // destructured; an awaited call alone reports false success.
    void intelligenceApi
      .crisisDiscovery({ query: trimmed })
      .then(({ data, error }) => {
        if (seq !== requestSeqRef.current) return;
        if (error) {
          setState({ status: 'none', query: trimmed, event: null, responders: [], camera: null });
          return;
        }
        const event = parseCrisisEvent(data);
        if (!event) {
          // Either not a crisis question, or hop 1 found no recent qualifying event. Both
          // are legitimate answers and both mean: say nothing, let ordinary search answer.
          setState({ status: 'none', query: trimmed, event: null, responders: [], camera: null });
          return;
        }
        setState({
          status: 'ready',
          query: trimmed,
          event,
          responders: parseCrisisResponders(data),
          // From the event ALONE. Responders are parsed on the next line and cannot
          // influence whether we fly, which is the zero-coverage guarantee.
          camera: resolveCrisisCamera(event),
        });
      })
      .catch(() => {
        // Defensive: a transport that rejects rather than resolving must still land on
        // silence, not on an unhandled promise.
        if (seq !== requestSeqRef.current) return;
        setState({ status: 'none', query: trimmed, event: null, responders: [], camera: null });
      });
  }, []);

  return { state, ask, dismiss };
}
