import { createContext, useContext, type ReactNode } from 'react';

/** Deterministic first Phil bubble. Same five objects Home paints. */
export type PhilFirstTurnPayload = {
  heading: string;
  lines: readonly string[];
  ask: string;
};

const PhilFirstTurnContext = createContext<PhilFirstTurnPayload | null>(null);

export function PhilFirstTurnProvider({
  value,
  children,
}: {
  value: PhilFirstTurnPayload | null;
  children: ReactNode;
}) {
  return <PhilFirstTurnContext.Provider value={value}>{children}</PhilFirstTurnContext.Provider>;
}

export function usePhilFirstTurn(): PhilFirstTurnPayload | null {
  return useContext(PhilFirstTurnContext);
}
