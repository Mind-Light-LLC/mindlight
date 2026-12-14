/**
 * usePhilOnboardingProgress — Phase 1c.
 *
 * Watches connector-status transitions so Phil can REACT to onboarding
 * progress in real time ("QuickBooks connected → syncing → pulled N
 * transactions → next, your bank"). Reuses the Phase 0 normalized connector
 * read (`integrationsApi.getNormalizedConnectorStatus`) so the dashboard and
 * Phil agree on what is connected and fresh.
 *
 * The hook polls `integration_connectors` (via the edge `get-connector-status`)
 * on an interval and surfaces a typed transition whenever a provider's status
 * changes, so callers can seed a Phil follow-up. It never writes — read-only,
 * tier/permission enforcement lives in the edge function.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { integrationsApi } from '@api';
import type { ConnectorStatusEntry } from '@api/domains/integrations';

export type PhilConnectorTransition = {
  provider: string;
  /** Status before this poll, or null when first observed. */
  from: string | null;
  to: string;
  entry: ConnectorStatusEntry;
  /** True when the provider moved into a connected/syncing/degraded state. */
  becameConnected: boolean;
};

export type UsePhilOnboardingProgressOptions = {
  /** Poll cadence in ms. Default 15s; pass a larger value to back off. */
  intervalMs?: number;
  /** When false, polling is paused (e.g. Phil panel closed). Default true. */
  enabled?: boolean;
  /** Called once per detected transition, in provider order. */
  onTransition?: (transition: PhilConnectorTransition) => void;
};

const CONNECTED_STATUSES = new Set(['connected', 'syncing', 'degraded']);

const diffConnectorStatuses = (
  previous: Map<string, string>,
  next: ConnectorStatusEntry[],
): PhilConnectorTransition[] => {
  const transitions: PhilConnectorTransition[] = [];
  for (const entry of next) {
    const from = previous.has(entry.provider) ? (previous.get(entry.provider) as string) : null;
    if (from === entry.status) continue;
    transitions.push({
      provider: entry.provider,
      from,
      to: entry.status,
      entry,
      becameConnected:
        CONNECTED_STATUSES.has(entry.status) && !(from != null && CONNECTED_STATUSES.has(from)),
    });
  }
  return transitions;
};

export const usePhilOnboardingProgress = (
  nonprofitId: string | null | undefined,
  options: UsePhilOnboardingProgressOptions = {},
) => {
  const { intervalMs = 15_000, enabled = true, onTransition } = options;

  const [connectors, setConnectors] = useState<ConnectorStatusEntry[]>([]);
  const [lastTransition, setLastTransition] = useState<PhilConnectorTransition | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  // Last-seen status per provider; survives re-renders without re-subscribing.
  const previousStatusesRef = useRef<Map<string, string>>(new Map());
  // Latest `onTransition` so the poll loop always calls the current callback.
  const onTransitionRef = useRef<UsePhilOnboardingProgressOptions['onTransition']>(onTransition);
  onTransitionRef.current = onTransition;

  const poll = useCallback(async () => {
    if (!nonprofitId) return;
    try {
      const next = await integrationsApi.getNormalizedConnectorStatus(nonprofitId);
      const transitions = diffConnectorStatuses(previousStatusesRef.current, next);
      const nextMap = new Map(next.map((entry) => [entry.provider, entry.status]));
      previousStatusesRef.current = nextMap;
      setConnectors(next);
      if (transitions.length > 0) {
        for (const transition of transitions) {
          onTransitionRef.current?.(transition);
        }
        setLastTransition(transitions[transitions.length - 1]);
      }
    } catch (error) {
      // Read-only polling; a transient failure should not surface as an error
      // to the user. Keep the prior snapshot and retry on the next tick.
      console.warn('[usePhilOnboardingProgress] poll failed:', error);
    }
  }, [nonprofitId]);

  useEffect(() => {
    if (!enabled || !nonprofitId) {
      setIsPolling(false);
      return undefined;
    }
    setIsPolling(true);
    // Reset baseline when the org changes so transitions are scoped per org.
    previousStatusesRef.current = new Map();
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      void poll();
    };
    tick();
    const handle = window.setInterval(tick, Math.max(3_000, intervalMs));
    return () => {
      cancelled = true;
      window.clearInterval(handle);
      setIsPolling(false);
    };
  }, [enabled, nonprofitId, intervalMs, poll]);

  return {
    connectors,
    lastTransition,
    isPolling,
    /** Force an immediate refresh (e.g. right after Phil launches a connect flow). */
    refresh: poll,
  };
};
