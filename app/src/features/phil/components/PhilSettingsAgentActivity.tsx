import React, { useCallback, useEffect, useRef, useState } from 'react';
import { intelligenceApi } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';
import { neutralGlass } from '@styles/accentGlass';

/**
 * The Activity view under one connected agent key in Settings: every read the
 * agent made and every change it proposed, newest first, a page at a time.
 * Opened inline by PhilSettingsAgentAccess for owners and admins; phil-ops
 * `agent-activity-list` refuses anyone else whatever this component shows.
 *
 * States: loading is a skeleton, empty says the agent has done nothing yet,
 * and a failed read is an error with a retry, never an empty list. Loading an
 * older page keeps what is already shown and carries its own error and retry.
 */

type Props = { nonprofitId: string; keyId: string; agentName: string };

type ActivityResult = Awaited<ReturnType<typeof intelligenceApi.listAgentActivity>>;
type ActivityEntry = NonNullable<ActivityResult['data']>['entries'][number];

const PAGE_SIZE = 25;
const LOAD_FAILED = 'Could not load this agent activity. Please retry.';

const STATUS_LABELS: Record<string, string> = {
  pending_approval: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  executed: 'Done',
  failed: 'Failed',
};

const OUTCOME_LABELS: Record<string, string> = { refused: 'Refused', error: 'Failed' };

const buttonStyle: React.CSSProperties = {
  padding: '0.4rem 0.65rem',
  borderRadius: '12px',
  border: '1px solid rgba(15, 23, 42, 0.1)',
  background: String(neutralGlass().background),
  fontSize: '0.72rem',
  fontWeight: 700,
  cursor: 'pointer',
};

/** "grant-summary" reads as "grant summary". */
function words(value: string): string {
  return value.replace(/[-_]+/g, ' ').trim() || value;
}

function sentenceCase(value: string): string {
  const text = words(value);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function whenLabel(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return 'at an unknown time';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function forWhom(entry: ActivityEntry): string {
  if (entry.actingPersonName) return ` for ${entry.actingPersonName}`;
  return entry.actingPersonId ? ' for a teammate' : '';
}

function describeEntry(entry: ActivityEntry): { action: string; detail: string | null } {
  if (entry.kind === 'read') {
    return {
      action: `Read ${words(entry.capability)}`,
      detail: entry.outcome ? (OUTCOME_LABELS[entry.outcome] ?? null) : null,
    };
  }
  return {
    action: `Proposed: ${entry.title}`,
    detail: STATUS_LABELS[entry.status] ?? sentenceCase(entry.status),
  };
}

/** Who an agent key acts for, from the key's own creator. Never a guess. */
export function AgentActsFor({
  name,
  personId,
}: {
  name?: string | null;
  personId?: string | null;
}) {
  const text = name
    ? `Acts for ${name}`
    : personId
      ? 'Acts for a teammate with no profile name'
      : 'Acts for an unrecorded person';
  return <span style={{ display: 'block', opacity: 0.75 }}>{text}</span>;
}

type ToggleProps = { open: boolean; keyId: string; agentName: string; onToggle: () => void };

/** The button on an agent key row that opens and closes its Activity view. */
export function AgentActivityToggle({ open, keyId, agentName, onToggle }: ToggleProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={`agent-activity-${keyId}`}
      aria-label={`Activity for ${agentName}`}
      onClick={onToggle}
      style={buttonStyle}
    >
      {open ? 'Hide activity' : 'Activity'}
    </button>
  );
}

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  const { action, detail } = describeEntry(entry);
  return (
    <li
      style={{
        padding: '0.35rem 0',
        borderBottom: '1px solid rgba(0,0,0,0.06)',
        fontSize: '0.72rem',
        lineHeight: 1.45,
        overflowWrap: 'anywhere',
      }}
    >
      <span style={{ fontWeight: 600 }}>{action}</span>
      {detail ? ` · ${detail}` : ''}
      <div style={{ opacity: 0.75 }}>
        <time dateTime={entry.at}>{whenLabel(entry.at)}</time>
        {forWhom(entry)}
      </div>
    </li>
  );
}

function errorMessage(error: Error | null): string {
  return error?.message || LOAD_FAILED;
}

export function PhilSettingsAgentActivity({ nonprofitId, keyId, agentName }: Props) {
  const request = useRef(0);
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError(null);
    setMoreError(null);
    setEntries([]);
    setNextCursor(null);
    try {
      const result = await intelligenceApi.listAgentActivity({
        nonprofitId,
        keyId,
        limit: PAGE_SIZE,
      });
      if (current !== request.current) return;
      if (result.error || !result.data) {
        setError(errorMessage(result.error));
      } else {
        setEntries(result.data.entries);
        setNextCursor(result.data.nextCursor);
      }
    } catch {
      if (current === request.current) setError(LOAD_FAILED);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [nonprofitId, keyId]);

  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const loadOlder = async () => {
    if (!nextCursor) return;
    const current = request.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const result = await intelligenceApi.listAgentActivity({
        nonprofitId,
        keyId,
        cursor: nextCursor,
        limit: PAGE_SIZE,
      });
      if (current !== request.current) return;
      if (result.error || !result.data) {
        setMoreError(errorMessage(result.error));
      } else {
        const page = result.data;
        setEntries((shown) => [...shown, ...page.entries]);
        setNextCursor(page.nextCursor);
      }
    } catch {
      if (current === request.current) setMoreError(LOAD_FAILED);
    } finally {
      if (current === request.current) setLoadingMore(false);
    }
  };

  const label = `Activity for ${agentName}`;
  let body: React.ReactNode;
  if (loading) {
    body = <SurfaceState state="loading" shape="rows" lines={3} label={`Loading ${label}`} />;
  } else if (error) {
    body = (
      <SurfaceState
        state="error"
        title="Activity could not be loaded"
        message={error}
        retry={() => void load()}
        retryLabel="Retry loading activity"
      />
    );
  } else if (entries.length === 0) {
    body = (
      <SurfaceState
        state="empty"
        title="No activity yet"
        description="This agent has not read or proposed anything."
        action={{ label: 'Check again', onClick: () => void load() }}
      />
    );
  } else {
    body = (
      <>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {entries.map((entry) => (
            <ActivityRow key={`${entry.kind}:${entry.id}`} entry={entry} />
          ))}
        </ul>
        {loadingMore && (
          <SurfaceState state="loading" shape="rows" lines={1} label="Loading older activity" />
        )}
        {moreError && (
          <p role="alert" style={{ fontSize: '0.72rem' }}>
            {moreError}{' '}
            <button type="button" onClick={() => void loadOlder()} style={buttonStyle}>
              Retry loading older activity
            </button>
          </p>
        )}
        {nextCursor && !loadingMore && !moreError && (
          <button
            type="button"
            onClick={() => void loadOlder()}
            style={{ ...buttonStyle, marginTop: '0.4rem' }}
          >
            Show older activity
          </button>
        )}
      </>
    );
  }

  return (
    <div
      id={`agent-activity-${keyId}`}
      role="region"
      aria-label={label}
      style={{ flexBasis: '100%' }}
    >
      {body}
    </div>
  );
}
