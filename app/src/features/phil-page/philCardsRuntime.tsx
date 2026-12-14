/**
 * React context providing live `PhilPageData` and clock to the four Phil Action Cards.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { PhilPageData } from './usePhilPageData';

export interface PhilCardsRuntime {
  readonly data: PhilPageData;
  readonly now: Date;
}

const PhilCardsContext = createContext<PhilCardsRuntime | null>(null);

export function PhilCardsDataProvider(p: {
  readonly data: PhilPageData;
  readonly now: Date;
  readonly children: ReactNode;
}) {
  return (
    <PhilCardsContext.Provider value={{ data: p.data, now: p.now }}>
      {p.children}
    </PhilCardsContext.Provider>
  );
}

export function usePhilCardsRuntime(): PhilCardsRuntime {
  const ctx = useContext(PhilCardsContext);
  if (!ctx) throw new Error('Phil action cards must render inside PhilCardsDataProvider.');
  return ctx;
}
