import React, { useCallback, useEffect, useState } from 'react';
import { orgActivityApi, type OrgActivityRow } from '@api';
import { isInternalTelemetryActivity } from '../grid/cards/record/sinceBriefModel';
import styles from './today.module.css';

export interface TodaySinceLastLookedProps {
  nonprofitId: string;
  setActiveTab: (tabId: string) => void;
}

/** Four newest rows keep Today a glance; what else loaded is counted under them, never dropped. */
const SINCE_LAST_LOOKED_PREVIEW = 4;

function isImessageActivity(row: OrgActivityRow): boolean {
  const ch =
    `${(row as { channel?: string | null; origin?: string | null }).channel ?? ''} ${(row as { origin?: string | null }).origin ?? ''} ${row.actionName ?? ''} ${row.capabilityKey ?? ''}`.toLowerCase();
  return /imessage|sms|channel_turn|by_text/.test(ch);
}

function humanizeActivityVerb(row: OrgActivityRow): string {
  const action = (row.actionName ?? '').trim();
  const entity = (row.targetType ?? '').replace(/_/g, ' ').trim();
  if (!action) return entity ? `updated ${entity}` : 'recorded an update in your workspace';
  const readable = action
    .replace(/^phil[._-]/i, '')
    .replace(/[._-]+/g, ' ')
    .trim()
    .toLowerCase();
  return entity && !readable.includes(entity.toLowerCase()) ? `${readable} (${entity})` : readable;
}

export const TodaySinceLastLooked: React.FC<TodaySinceLastLookedProps> = ({
  nonprofitId,
  setActiveTab,
}) => {
  const [rows, setRows] = useState<OrgActivityRow[]>([]);
  // The feed returns one page; a next cursor means older rows exist past it.
  const [hasOlder, setHasOlder] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadActivity = useCallback(async () => {
    if (!nonprofitId) {
      setRows([]);
      setHasOlder(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const result = await orgActivityApi.listOrgActivity({ nonprofitId, limit: 6 });
    if (result.error) {
      setError(result.error instanceof Error ? result.error.message : String(result.error));
      setRows([]);
      setHasOlder(false);
    } else {
      const meaningful = (result.data?.rows ?? []).filter(
        (row) => !isInternalTelemetryActivity(row),
      );
      setRows(meaningful);
      setHasOlder(Boolean(result.data?.nextCursor));
    }
    setLoading(false);
  }, [nonprofitId]);

  const hiddenCount = Math.max(0, rows.length - SINCE_LAST_LOOKED_PREVIEW);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  return (
    <section aria-label="Since you last looked" data-testid="today-since-last-looked">
      <div className={styles.sectionHead}>
        Since you last looked ·{' '}
        <button type="button" className={styles.btnQuiet} onClick={() => setActiveTab('phil')}>
          Open the thread
        </button>
      </div>
      <div className={styles.trail}>
        {error ? (
          <div className={styles.trailEmpty} role="alert" data-testid="today-since-error">
            <span>Could not load recent activity: {error}</span>{' '}
            <button type="button" className={styles.btnQuiet} onClick={() => void loadActivity()}>
              Try again
            </button>
          </div>
        ) : loading && rows.length === 0 ? (
          <div className={styles.trailEmpty} data-testid="today-since-loading">
            Loading recent activity...
          </div>
        ) : rows.length === 0 ? (
          <div className={styles.trailEmpty} data-testid="today-since-empty">
            No recent agent activity recorded yet.
          </div>
        ) : (
          rows.slice(0, SINCE_LAST_LOOKED_PREVIEW).map((row) => {
            const fromText = isImessageActivity(row);
            const parsed = new Date(row.occurredAt);
            const whenLabel = Number.isNaN(parsed.getTime())
              ? ''
              : parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
            return (
              <div
                key={row.id}
                className={`${styles.trailRow} ${styles.trailRowStatic}`}
                data-testid={`today-since-row-${row.id}`}
              >
                <div className={styles.trailIco} aria-hidden="true">
                  {fromText ? 'T' : 'P'}
                </div>
                <div className={styles.trailBody}>
                  <div className={styles.trailTitle}>
                    <strong>{fromText ? 'Phil on iMessage' : 'Phil'}</strong>{' '}
                    {humanizeActivityVerb(row)}
                  </div>
                </div>
                <span className={styles.trailChip}>{whenLabel}</span>
              </div>
            );
          })
        )}
        {hiddenCount > 0 ? (
          <div
            className={`${styles.trailRow} ${styles.trailRowStatic}`}
            data-testid="today-since-hidden-count"
          >
            <p className={styles.trailSub}>
              {hasOlder ? `At least ${hiddenCount} more.` : `${hiddenCount} more.`}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
};
