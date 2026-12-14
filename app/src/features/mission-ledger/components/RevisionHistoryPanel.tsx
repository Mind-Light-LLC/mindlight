import React, { useEffect, useState } from 'react';

import { missionLedger } from '@api';
import type { LedgerRevision } from '@api';

import type { LedgerSectionKey } from '../hooks/useMissionLedgerEditing';

export interface RevisionHistoryPanelProps {
  nonprofitId: string;
  section: LedgerSectionKey;
  /** Optional entity filter for per-row history (e.g. one pillar). */
  entityId?: string;
  /** Optional cache-busting token; bump to refetch after a save. */
  refreshKey?: number;
  /** Max revisions to show in the panel. */
  limit?: number;
}

/**
 * Section → revisions.section literal mapping.
 *
 * `missionLedger_revisions.section` uses `mission | pillar | aspiration |
 * voice_profile` (singular). The editing hook keys are
 * `mission | pillars | aspirations | voice_profile`. Convert here to keep
 * each surface using the term that best fits it.
 */
const SECTION_MAP: Record<LedgerSectionKey, 'mission' | 'pillar' | 'aspiration' | 'voice_profile'> =
  {
    mission: 'mission',
    pillars: 'pillar',
    aspirations: 'aspiration',
    voice_profile: 'voice_profile',
  };

const panelStyle: React.CSSProperties = {
  padding: '0.75rem 0',
  borderTop: '1px solid rgba(245, 240, 225, 0.08)',
  marginTop: '0.75rem',
};

const headingStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'rgba(225, 220, 205, 0.55)',
  margin: '0 0 0.5rem 0',
};

const emptyStyle: React.CSSProperties = {
  fontSize: '0.82rem',
  color: 'rgba(225, 220, 205, 0.45)',
  margin: 0,
  fontStyle: 'italic',
};

const listStyle: React.CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
};

const itemStyle: React.CSSProperties = {
  fontSize: '0.82rem',
  color: 'rgba(225, 220, 205, 0.78)',
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'baseline',
};

const operationStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: 'rgba(212, 175, 55, 0.85)',
  minWidth: '4rem',
};

const timestampStyle: React.CSSProperties = {
  fontSize: '0.74rem',
  color: 'rgba(225, 220, 205, 0.45)',
};

const errorStyle: React.CSSProperties = {
  fontSize: '0.82rem',
  color: 'rgba(245, 180, 180, 0.92)',
  margin: 0,
};

function formatTimestamp(value: string): string {
  try {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function summarizeRevision(revision: LedgerRevision): string {
  if (revision.reason && revision.reason.trim().length > 0) {
    return revision.reason.trim();
  }
  if (revision.actor_kind === 'bootstrap') return 'Bootstrapped from public sources.';
  if (revision.actor_kind === 'phil') return 'Phil-proposed change accepted.';
  if (revision.operation === 'insert') return 'New row created.';
  if (revision.operation === 'delete') return 'Row removed.';
  return 'Row updated.';
}

/**
 * Read-only revision history panel. Reads through `missionLedger.listRevisions`
 * (RLS denies any write path to `mission_ledger_revisions`; rows arrive via
 * trigger). Re-fetches when `refreshKey` changes — the parent bumps that
 * after a successful save.
 */
export function RevisionHistoryPanel({
  nonprofitId,
  section,
  entityId,
  refreshKey,
  limit = 10,
}: RevisionHistoryPanelProps) {
  const [revisions, setRevisions] = useState<LedgerRevision[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const result = await missionLedger.listRevisions(nonprofitId, {
        section: SECTION_MAP[section],
        entityId,
        limit,
      });
      if (cancelled) return;
      if (result.error) {
        setError(result.error.message || 'Failed to load revisions.');
        setRevisions([]);
      } else {
        setRevisions(result.data ?? []);
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, section, entityId, limit, refreshKey]);

  return (
    <div data-testid={`revision-history-${section}`} style={panelStyle}>
      <p style={headingStyle}>Revision history</p>
      {loading && revisions.length === 0 ? (
        <p style={emptyStyle}>Loading revisions…</p>
      ) : error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : revisions.length === 0 ? (
        <p style={emptyStyle}>
          No revisions yet. Once edits happen they appear here, newest first.
        </p>
      ) : (
        <ul style={listStyle}>
          {revisions.map((revision) => (
            <li key={revision.id} data-testid={`revision-${revision.id}`} style={itemStyle}>
              <span style={operationStyle}>{revision.operation}</span>
              <span style={{ flex: 1 }}>{summarizeRevision(revision)}</span>
              <span style={timestampStyle}>{formatTimestamp(revision.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
