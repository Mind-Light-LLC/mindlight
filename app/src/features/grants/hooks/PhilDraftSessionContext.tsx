/**
 * One Phil draft session, shared across the writing workspace.
 *
 * The sheet (NarrativeSectionEditor) shows the draft arriving; the Data Library
 * rail lights the sources it cited. They sit in different columns of
 * GrantWorkspaceShell, so the session lives above both. Outside the shell (the
 * Answer Studio card, a test) there is no provider, and `usePhilDraftSession`
 * falls back to a local session so the same drafter component works alone.
 */

import React, { createContext, useContext } from 'react';
import { usePhilSectionDraft, type UsePhilSectionDraftResult } from './usePhilSectionDraft';

/** Exported so a harness or a test can supply a session without a Phil round trip. */
export const PhilDraftSessionContext = createContext<UsePhilSectionDraftResult | null>(null);

export function PhilDraftSessionProvider({ children }: { children: React.ReactNode }) {
  const session = usePhilSectionDraft();
  return (
    <PhilDraftSessionContext.Provider value={session}>{children}</PhilDraftSessionContext.Provider>
  );
}

/** The shared session, or null when no provider is above the caller. */
export function usePhilDraftSessionOptional(): UsePhilSectionDraftResult | null {
  return useContext(PhilDraftSessionContext);
}

/**
 * The shared session when one exists, else a session local to the caller. The
 * local hook is always called so the hook order never changes between renders.
 */
export function usePhilDraftSession(): UsePhilSectionDraftResult {
  const shared = useContext(PhilDraftSessionContext);
  const local = usePhilSectionDraft();
  return shared ?? local;
}
