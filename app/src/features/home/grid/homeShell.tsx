/**
 * What Home's cards need from the shell and cannot read from the page data: the
 * navigation their pop-ups reuse (`TodayNeedsYou` sends a reader to a tab) and who is
 * looking (`TasksSurface` takes the viewer's id). `HomeCardPage` sets it once above the
 * grid; a card reads it with `useHomeShell` and never takes it as a prop.
 */
import { createContext, useContext, type ReactNode } from 'react';

export interface HomeShell {
  /** Shell navigation, as `HomeView` receives it. */
  setActiveTab: (tabId: string) => void;
  /** The signed-in person, or null when unknown. */
  userId: string | null;
}

const HomeShellContext = createContext<HomeShell | null>(null);

interface ProviderProps {
  value: HomeShell;
  children: ReactNode;
}

export function HomeShellProvider({ value, children }: ProviderProps) {
  return <HomeShellContext.Provider value={value}>{children}</HomeShellContext.Provider>;
}

/** The shell a Home card runs in. Throws outside the page, which is a wiring mistake. */
export function useHomeShell(): HomeShell {
  const value = useContext(HomeShellContext);
  if (!value) throw new Error('useHomeShell needs a HomeShellProvider above it.');
  return value;
}
