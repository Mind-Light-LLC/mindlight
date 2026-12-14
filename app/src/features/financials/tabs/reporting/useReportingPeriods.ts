import { useCallback, useEffect, useRef, useState } from 'react';
import { fiscalPeriodsApi, type FiscalPeriod } from '@api';

type State = {
  org: string;
  periods: FiscalPeriod[];
  activeId: string | null;
  loading: boolean;
  error: string | null;
};
const empty = (org: string): State => ({
  org,
  periods: [],
  activeId: null,
  loading: true,
  error: null,
});

export function useReportingPeriods(nonprofitId: string) {
  const [state, setState] = useState<State>(() => empty(nonprofitId));
  const request = useRef(0);
  const reload = useCallback(async () => {
    const current = ++request.current;
    setState((previous) => ({
      ...(previous.org === nonprofitId ? previous : empty(nonprofitId)),
      loading: true,
      error: null,
    }));
    const { data, error } = await fiscalPeriodsApi.list(nonprofitId);
    if (current !== request.current) return;
    if (error || !data) {
      const message = error?.message ?? 'Periods could not be loaded.';
      setState({ ...empty(nonprofitId), loading: false, error: message });
      throw new Error(message);
    }
    setState((previous) => ({
      org: nonprofitId,
      periods: data,
      loading: false,
      error: null,
      activeId: data.some((p) => p.id === previous.activeId)
        ? previous.activeId
        : (data[0]?.id ?? null),
    }));
  }, [nonprofitId]);
  useEffect(() => {
    void reload().catch(() => undefined);
    return () => {
      request.current += 1;
    };
  }, [reload]);
  const visible = state.org === nonprofitId ? state : empty(nonprofitId);
  const select = (id: string) =>
    setState((previous) =>
      previous.org === nonprofitId && previous.periods.some((p) => p.id === id)
        ? { ...previous, activeId: id }
        : previous,
    );
  return {
    ...visible,
    active: visible.periods.find((p) => p.id === visible.activeId) ?? null,
    select,
    reload,
  };
}
