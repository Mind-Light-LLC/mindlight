import {
  getMonitoringRelease,
  latestCorrelationId,
  recentFailedCalls,
} from '@lib/monitoringFailedCalls';
import { scrubText } from '@lib/monitoringScrub';

/**
 * What the client attaches to a flag and shows before send: only what it
 * already holds (route, release, the last correlation id, the last failed
 * calls, the event id and error line a door hands over, user agent, viewport).
 * Every free-text field passes through the scrubber Sentry's beforeSend uses,
 * so an email in an error message never reaches the row. A type alias, not an
 * interface, so it satisfies the row's jsonb shape.
 */
export type FlagFailedCall = { functionName: string; status: number | null; at: string };

export type FlagEvidence = {
  route: string;
  release: string;
  correlation_id: string | null;
  sentry_event_id: string | null;
  error: string | null;
  recent_failed_calls: FlagFailedCall[];
  user_agent: string;
  viewport: string;
};

export const FAILED_CALLS_KEPT = 5;

const scrubOrNull = (value: string | null | undefined): string | null =>
  typeof value === 'string' && value.trim() ? scrubText(value.trim()) : null;

export function collectEvidence(partial: Partial<FlagEvidence> = {}): FlagEvidence {
  const hasWindow = typeof window !== 'undefined';
  const calls = (partial.recent_failed_calls ?? recentFailedCalls())
    .slice(0, FAILED_CALLS_KEPT)
    .map((c) => ({
      functionName: scrubText(c.functionName),
      status: typeof c.status === 'number' ? c.status : null,
      at: c.at,
    }));
  return {
    route: scrubText(partial.route ?? (hasWindow ? window.location.pathname : '')),
    release: partial.release ?? getMonitoringRelease(),
    correlation_id: scrubOrNull(partial.correlation_id ?? latestCorrelationId()),
    sentry_event_id: scrubOrNull(partial.sentry_event_id),
    error: scrubOrNull(partial.error?.split('\n')[0]),
    recent_failed_calls: calls,
    user_agent: scrubText(
      partial.user_agent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : ''),
    ),
    viewport: partial.viewport ?? (hasWindow ? `${window.innerWidth}x${window.innerHeight}` : ''),
  };
}
