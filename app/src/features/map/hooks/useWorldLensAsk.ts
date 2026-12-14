/**
 * The ask side of the World Lens Phil sheet. Fires only on an explicit ask
 * (Enter, the chip, a finished dictation), never on keystrokes, and every
 * failure path lands on a stated error with a retry, never on silence.
 */
import { useCallback, useRef, useState } from 'react';
import type { AskAnswer } from '../utils/worldLensAsk';
import type { WorldLensIntent } from '../utils/worldLensIntent';

export type WorldLensAskState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  question: string;
  answer: AskAnswer | null;
  error: string | null;
  minimized: boolean;
};

/* eslint-disable no-restricted-syntax -- the ask runner and its verbs load on the first ask, keeping discovery-public under its bundle baseline */
const loadAsk = () => import('../utils/worldLensAsk');
/* eslint-enable no-restricted-syntax */

const IDLE: WorldLensAskState = {
  status: 'idle',
  question: '',
  answer: null,
  error: null,
  minimized: false,
};

export function useWorldLensAsk() {
  const [state, setState] = useState<WorldLensAskState>(IDLE);
  const seqRef = useRef(0);

  const ask = useCallback((question: string, intent: WorldLensIntent) => {
    const seq = ++seqRef.current;
    setState({ status: 'loading', question, answer: null, error: null, minimized: false });
    void loadAsk()
      .then(({ askWorldLens }) => askWorldLens(question, intent))
      .then(({ answer, error }) => {
        if (seq !== seqRef.current) return;
        if (error || !answer) {
          setState({
            status: 'error',
            question,
            answer: null,
            error: error?.message ?? 'No answer.',
            minimized: false,
          });
          return;
        }
        setState({ status: 'ready', question, answer, error: null, minimized: false });
      })
      .catch((error: unknown) => {
        if (seq !== seqRef.current) return;
        const message = error instanceof Error ? error.message : 'The answer could not load.';
        setState({ status: 'error', question, answer: null, error: message, minimized: false });
      });
  }, []);

  const dismiss = useCallback(() => {
    seqRef.current += 1;
    setState(IDLE);
  }, []);

  const toggleMinimized = useCallback(() => {
    setState((prev) => ({ ...prev, minimized: !prev.minimized }));
  }, []);

  return { state, ask, dismiss, toggleMinimized };
}
