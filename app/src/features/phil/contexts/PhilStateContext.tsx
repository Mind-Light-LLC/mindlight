import {
  createContext,
  useCallback,
  useContext,
  useReducer,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { PhilMessage, PhilThinkingState } from '../types';

/**
 * Survives PhilView remounts because it lives in {@link PhilStateProvider}, which is
 * hoisted above the dashboard tab-switch boundary. Records which conversation the shared
 * chat store currently reflects so a remount pointing at the SAME conversation can skip
 * the ephemeral reset + re-hydration (which would otherwise wipe in-progress input,
 * thinking, and streaming). Per-mount refs cannot carry this signal because they reset on
 * every remount. See usePhilConversationSwitchEffect.
 */
export type PhilHydrationTracker = {
  hasHydrated: boolean;
  hydratedConversationId: string | null;
};

export const initialPhilThinkingState: PhilThinkingState = {
  isActive: false,
  currentStep: '',
  thinkingUi: 'cursor',
  logs: [],
  steps: [],
  liveActivityLine: null,
  activityLog: [],
};

export type PhilChatSurfaceState = {
  messages: PhilMessage[];
  input: string;
  isTyping: boolean;
  thinkingState: PhilThinkingState;
  streamingIdx: number;
  isQueueProcessing: boolean;
  queueLength: number;
};

export type PhilChatSurfaceAction =
  | { type: 'MESSAGES'; update: SetStateAction<PhilMessage[]> }
  | { type: 'INPUT'; update: SetStateAction<string> }
  | { type: 'IS_TYPING'; value: boolean }
  | { type: 'THINKING'; update: SetStateAction<PhilThinkingState> }
  | { type: 'STREAMING_IDX'; value: number }
  | { type: 'IS_QUEUE_PROCESSING'; value: boolean }
  | { type: 'QUEUE_LENGTH'; value: number };

const initialSurfaceState: PhilChatSurfaceState = {
  messages: [],
  input: '',
  isTyping: false,
  thinkingState: initialPhilThinkingState,
  streamingIdx: -1,
  isQueueProcessing: false,
  queueLength: 0,
};

function applyUpdate<T>(prev: T, update: SetStateAction<T>): T {
  return typeof update === 'function' ? (update as (p: T) => T)(prev) : update;
}

export function philChatSurfaceReducer(
  state: PhilChatSurfaceState,
  action: PhilChatSurfaceAction,
): PhilChatSurfaceState {
  switch (action.type) {
    case 'MESSAGES':
      return { ...state, messages: applyUpdate(state.messages, action.update) };
    case 'INPUT':
      return { ...state, input: applyUpdate(state.input, action.update) };
    case 'IS_TYPING':
      return { ...state, isTyping: action.value };
    case 'THINKING': {
      const next =
        typeof action.update === 'function'
          ? action.update(state.thinkingState)
          : { ...initialPhilThinkingState, ...action.update };
      return { ...state, thinkingState: next };
    }
    case 'STREAMING_IDX':
      return { ...state, streamingIdx: action.value };
    case 'IS_QUEUE_PROCESSING':
      return { ...state, isQueueProcessing: action.value };
    case 'QUEUE_LENGTH':
      return { ...state, queueLength: action.value };
    default:
      return state;
  }
}

const PhilDispatchContext = createContext<Dispatch<PhilChatSurfaceAction> | null>(null);
const PhilMessagesContext = createContext<PhilMessage[]>(initialSurfaceState.messages);
const PhilInputContext = createContext<string>(initialSurfaceState.input);
const PhilIsTypingContext = createContext<boolean>(initialSurfaceState.isTyping);
const PhilThinkingContext = createContext<PhilThinkingState>(initialSurfaceState.thinkingState);
const PhilStreamingIdxContext = createContext<number>(initialSurfaceState.streamingIdx);
const PhilQueueProcessingContext = createContext<boolean>(initialSurfaceState.isQueueProcessing);
const PhilQueueLengthContext = createContext<number>(initialSurfaceState.queueLength);
const PhilHydrationRefContext = createContext<MutableRefObject<PhilHydrationTracker> | null>(null);

export function PhilStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(philChatSurfaceReducer, initialSurfaceState);
  // A ref, not reducer state: reading it must not re-run the conversation-switch
  // effect, and it must survive PhilView remounts (this provider sits above the
  // tab-switch boundary, so the ref identity is stable across remounts).
  const hydrationRef = useRef<PhilHydrationTracker>({
    hasHydrated: false,
    hydratedConversationId: null,
  });

  return (
    <PhilDispatchContext.Provider value={dispatch}>
      <PhilHydrationRefContext.Provider value={hydrationRef}>
        <PhilMessagesContext.Provider value={state.messages}>
          <PhilInputContext.Provider value={state.input}>
            <PhilIsTypingContext.Provider value={state.isTyping}>
              <PhilThinkingContext.Provider value={state.thinkingState}>
                <PhilStreamingIdxContext.Provider value={state.streamingIdx}>
                  <PhilQueueProcessingContext.Provider value={state.isQueueProcessing}>
                    <PhilQueueLengthContext.Provider value={state.queueLength}>
                      {children}
                    </PhilQueueLengthContext.Provider>
                  </PhilQueueProcessingContext.Provider>
                </PhilStreamingIdxContext.Provider>
              </PhilThinkingContext.Provider>
            </PhilIsTypingContext.Provider>
          </PhilInputContext.Provider>
        </PhilMessagesContext.Provider>
      </PhilHydrationRefContext.Provider>
    </PhilDispatchContext.Provider>
  );
}

export function usePhilHydrationRef(): MutableRefObject<PhilHydrationTracker> {
  const ref = useContext(PhilHydrationRefContext);
  if (!ref) {
    throw new Error('usePhilHydrationRef must be used within PhilStateProvider');
  }
  return ref;
}

export function useOptionalPhilHydrationRef(): MutableRefObject<PhilHydrationTracker> | null {
  return useContext(PhilHydrationRefContext);
}

export function usePhilChatDispatch(): Dispatch<PhilChatSurfaceAction> {
  const dispatch = useContext(PhilDispatchContext);
  if (!dispatch) {
    throw new Error('usePhilChatDispatch must be used within PhilStateProvider');
  }
  return dispatch;
}

export function usePhilMessages(): PhilMessage[] {
  return useContext(PhilMessagesContext);
}

export function usePhilInput(): string {
  return useContext(PhilInputContext);
}

export function usePhilIsTyping(): boolean {
  return useContext(PhilIsTypingContext);
}

export function usePhilThinkingState(): PhilThinkingState {
  return useContext(PhilThinkingContext);
}

export function usePhilStreamingIdx(): number {
  return useContext(PhilStreamingIdxContext);
}

export function usePhilIsQueueProcessing(): boolean {
  return useContext(PhilQueueProcessingContext);
}

export function usePhilQueueLength(): number {
  return useContext(PhilQueueLengthContext);
}

export function usePhilMessagesSetter() {
  const dispatch = usePhilChatDispatch();
  return useCallback(
    (update: SetStateAction<PhilMessage[]>) => dispatch({ type: 'MESSAGES', update }),
    [dispatch],
  );
}

export function usePhilInputSetter() {
  const dispatch = usePhilChatDispatch();
  return useCallback(
    (update: SetStateAction<string>) => dispatch({ type: 'INPUT', update }),
    [dispatch],
  );
}

export function usePhilIsTypingSetter() {
  const dispatch = usePhilChatDispatch();
  return useCallback((value: boolean) => dispatch({ type: 'IS_TYPING', value }), [dispatch]);
}

export function usePhilThinkingSetter() {
  const dispatch = usePhilChatDispatch();
  return useCallback(
    (update: SetStateAction<PhilThinkingState>) => dispatch({ type: 'THINKING', update }),
    [dispatch],
  );
}

export function usePhilStreamingIdxSetter() {
  const dispatch = usePhilChatDispatch();
  return useCallback((value: number) => dispatch({ type: 'STREAMING_IDX', value }), [dispatch]);
}
