/**
 * The context every Programs card reads through, on its own so a card module and a page
 * that borrows one (Home borrows `enrolled`) reach it without today's Programs hooks.
 * `ProgramsPageDataProvider.tsx` fills it from those hooks; `borrowed.tsx` fills it from
 * one narrow read; a fixture or preview fills it by value.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { ProgramsPageData } from './programsPageData';

const ProgramsPageDataContext = createContext<ProgramsPageData | null>(null);

interface ValueProps {
  value: ProgramsPageData;
  children: ReactNode;
}

/** Hands cards a value built elsewhere: a fixture, a preview, or a page that borrows a card. */
export function ProgramsPageDataValue({ value, children }: ValueProps) {
  return (
    <ProgramsPageDataContext.Provider value={value}>{children}</ProgramsPageDataContext.Provider>
  );
}

/** What every Programs card reads. Throws outside a provider, which is a wiring mistake. */
export function useProgramsPageData(): ProgramsPageData {
  const value = useContext(ProgramsPageDataContext);
  if (!value) throw new Error('useProgramsPageData needs a ProgramsPageDataProvider above it.');
  return value;
}
