import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  useBackgroundActionStore,
  WorkspacePhilSignalsStoreContext,
} from '../hooks/useBackgroundActionRunner';

type TabSignals = Record<string, number>;

const storageKey = (id: string) => `mindlight_phil_tab_signals_${id}`;

function readStored(nonprofitId: string | null | undefined): TabSignals {
  if (!nonprofitId || typeof sessionStorage === 'undefined') return {};
  try {
    const parsed = JSON.parse(
      sessionStorage.getItem(storageKey(nonprofitId)) || 'null',
    ) as TabSignals | null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function persist(nonprofitId: string | null | undefined, next: TabSignals | null) {
  if (!nonprofitId || typeof sessionStorage === 'undefined') return;
  try {
    if (next) sessionStorage.setItem(storageKey(nonprofitId), JSON.stringify(next));
    else sessionStorage.removeItem(storageKey(nonprofitId));
  } catch {
    /* ignore quota */
  }
}

type WorkspacePhilSignalsValue = {
  tabSignals: TabSignals;
  bumpTabSignal: (modeKey: string, delta?: number) => void;
  clearTabSignal: (modeKey: string) => void;
  clearAll: () => void;
};

const noop = () => {};
const FALLBACK_SIGNALS: WorkspacePhilSignalsValue = {
  tabSignals: {},
  bumpTabSignal: noop,
  clearTabSignal: noop,
  clearAll: noop,
};

export function WorkspacePhilSignalsProvider({
  nonprofitId,
  children,
}: {
  nonprofitId: string | null | undefined;
  children: React.ReactNode;
}) {
  const np = nonprofitId ?? null;
  const [tabSignals, setTabSignals] = useState<TabSignals>(() => readStored(np));

  useEffect(() => {
    setTabSignals(readStored(np));
  }, [np]);

  const bumpTabSignal = useCallback(
    (modeKey: string, delta = 1) => {
      setTabSignals((prev) => {
        const next = { ...prev, [modeKey]: (prev[modeKey] ?? 0) + Math.max(1, Math.floor(delta)) };
        persist(np, next);
        return next;
      });
    },
    [np],
  );

  const clearTabSignal = useCallback(
    (modeKey: string) => {
      setTabSignals((prev) => {
        if (!(prev[modeKey] ?? 0)) return prev;
        const next = { ...prev, [modeKey]: 0 };
        persist(np, next);
        return next;
      });
    },
    [np],
  );

  const clearAll = useCallback(() => {
    setTabSignals({});
    persist(np, null);
  }, [np]);

  const runner = useBackgroundActionStore({ nonprofitId: np, bumpTabSignal });
  const value = useMemo(
    () => ({ tabSignals, bumpTabSignal, clearTabSignal, clearAll, runner }),
    [tabSignals, bumpTabSignal, clearTabSignal, clearAll, runner],
  );

  return (
    <WorkspacePhilSignalsStoreContext.Provider value={value}>
      {children}
    </WorkspacePhilSignalsStoreContext.Provider>
  );
}

export function useWorkspacePhilSignals(): WorkspacePhilSignalsValue {
  return useContext(WorkspacePhilSignalsStoreContext) ?? FALLBACK_SIGNALS;
}
