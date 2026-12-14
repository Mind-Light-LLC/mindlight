import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

export interface CreateAccountAttempt {
  isCurrent: () => boolean;
  assertCurrent: (claimantId?: string) => void;
  run: <T>(operation: () => Promise<T>) => Promise<T>;
}

export function useCreateAccountAttempt(identity: string | null) {
  const state = useRef({
    mounted: false,
    generation: 0,
    identity,
    establishingSession: false,
    claimantId: null as string | null,
    identityChanged: false,
  });
  const [identityRevision, setIdentityRevision] = useState(0);
  const invalidateIdentity = useCallback(() => {
    state.current.generation += 1;
    state.current.identityChanged = true;
    setIdentityRevision((revision) => revision + 1);
  }, []);
  useLayoutEffect(() => {
    const current = state.current;
    current.mounted = true;
    return () => {
      current.mounted = false;
    };
  }, []);
  useLayoutEffect(() => {
    const current = state.current;
    if (current.identity === identity) return;
    const firstSession =
      current.identity === null &&
      identity !== null &&
      (current.generation === 0 ||
        current.claimantId === identity ||
        (current.establishingSession && current.claimantId === null));
    current.identity = identity;
    if (!firstSession) invalidateIdentity();
  }, [identity, invalidateIdentity]);

  const capture = useCallback((): CreateAccountAttempt => {
    const generation = state.current.generation;
    const isCurrent = () => state.current.mounted && state.current.generation === generation;
    const assertCurrent = (claimantId?: string) => {
      if (!isCurrent()) throw new Error('This account attempt is no longer active.');
      if (claimantId && state.current.identity && state.current.identity !== claimantId) {
        invalidateIdentity();
      }
      if (!isCurrent()) throw new Error('This account attempt is no longer active.');
      if (claimantId) state.current.claimantId = claimantId;
    };
    return {
      isCurrent,
      assertCurrent,
      run: async <T>(operation: () => Promise<T>) => {
        assertCurrent();
        try {
          const result = await operation();
          assertCurrent();
          return result;
        } catch (error) {
          assertCurrent();
          throw error;
        }
      },
    };
  }, [invalidateIdentity]);
  const begin = useCallback(
    (options?: { establishingSession?: boolean }) => {
      state.current.generation += 1;
      state.current.establishingSession = options?.establishingSession ?? false;
      state.current.claimantId = null;
      return capture();
    },
    [capture],
  );
  const invalidate = useCallback(() => {
    state.current.generation += 1;
  }, []);
  const consumeIdentityChange = useCallback(() => {
    const changed = state.current.identityChanged;
    state.current.identityChanged = false;
    return changed;
  }, []);
  return useMemo(
    () => ({ begin, capture, invalidate, identityRevision, consumeIdentityChange }),
    [begin, capture, invalidate, identityRevision, consumeIdentityChange],
  );
}

export type CreateAccountAttempts = ReturnType<typeof useCreateAccountAttempt>;
