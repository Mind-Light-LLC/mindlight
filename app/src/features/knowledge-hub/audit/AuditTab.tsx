/**
 * Audit log tab: the org-wide "who did what, with what output" feed. All /
 * Pending / Mine filters (Pending carries the retired queue tab's inline
 * Approve and Reject, server-enforced approver role; Mine carries the retired
 * personal activity scope). Rows paginate beyond the old 80-row cap via the
 * per-source cursor; the window shown is the surviving audit_logs retention
 * window, stated honestly.
 */
import React, { useMemo, useState } from 'react';
import DatePicker from '@components/ui/DatePicker';
import { SurfaceState } from '@components/ui/SurfaceState';
import { orgActivityApi, type OrgActivityDetailResult, type OrgActivityRow } from '@api';
import { triggerDownload } from '@lib/export/pdfHelpers';
import { radius, typography } from '@styles/tokens';
import { AuditDetailView } from './AuditDetailView';
import { AuditRow } from './AuditRow';
import { resolveAuditWorkspace } from './actionWorkspaceMap';
import { buildAuditSummary } from './auditSummaries';
import { useAuditFeed, type AuditFeedFilter } from './useAuditFeed';
import { hubApproveWorkItem, hubRejectWorkItem } from '../hubMutations';
import { MemoryActionButton } from '../memories/MemoryActionButton';
import { HUB_TOKENS, hubKickerStyle } from '../knowledgeHubTokens';
import type { KnowledgeHubWorkspaceFilter } from '../useKnowledgeHubController';
import type { TeamMember } from '../types';

export interface AuditTabProps {
  isOpen: boolean;
  nonprofitId: string;
  canManage: boolean;
  currentUserId: string | null;
  currentMember: TeamMember | null;
  initialFilter?: AuditFeedFilter;
  workspaceFilter?: KnowledgeHubWorkspaceFilter | null;
  setActiveTab?: (tabId: string) => void;
}

const FILTERS: Array<{ id: AuditFeedFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'mine', label: 'Mine' },
];

function matchesAuditWorkspace(
  row: OrgActivityRow,
  filter?: KnowledgeHubWorkspaceFilter | null,
): boolean {
  if (!filter) return true;
  const ws = resolveAuditWorkspace(row);
  if (filter === 'finances') return ws === 'financials';
  return filter === 'unfiled'
    ? !['grants', 'financials', 'donors', 'programs'].includes(ws)
    : ws === filter;
}

function buildAuditCsv(rows: OrgActivityRow[], fromDate: string, toDate: string): string {
  const fromMs = fromDate ? Date.parse(`${fromDate}T00:00:00Z`) : null;
  const toMs = toDate ? Date.parse(`${toDate}T23:59:59Z`) : null;
  const lines = ['Date,Actor,Summary,Status,Source'];
  for (const r of rows) {
    const ms = Date.parse(r.occurredAt);
    if (!Number.isNaN(ms) && ((fromMs !== null && ms < fromMs) || (toMs !== null && ms > toMs)))
      continue;
    const actor = r.actor?.fullName || (r.isAgent ? 'Phil' : 'Team member');
    lines.push(
      [r.occurredAt, actor, buildAuditSummary(r), r.status ?? 'recorded', r.source]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function AuditTab({
  isOpen,
  nonprofitId,
  canManage,
  currentUserId,
  currentMember,
  initialFilter = 'all',
  workspaceFilter = null,
  setActiveTab,
}: AuditTabProps) {
  const [filter, setFilter] = useState<AuditFeedFilter>(initialFilter);
  const feed = useAuditFeed({ isOpen, nonprofitId, filter });
  const [detail, setDetail] = useState<OrgActivityDetailResult | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [failedDetail, setFailedDetail] = useState<OrgActivityRow | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const visibleRows = useMemo(
    () => feed.rows.filter((row) => matchesAuditWorkspace(row, workspaceFilter)),
    [feed.rows, workspaceFilter],
  );

  const openDetail = async (row: OrgActivityRow) => {
    setDetailLoading(true);
    setFailedDetail(null);
    try {
      const result = await orgActivityApi.getOrgActivityDetail({
        nonprofitId,
        source: row.source,
        id: row.id,
      });
      if (result.error || !result.data) throw new Error('Activity record unavailable');
      setDetail(result.data);
    } catch {
      setFailedDetail(row);
    } finally {
      setDetailLoading(false);
    }
  };

  const approve = async (row: OrgActivityRow) => {
    if (!row.targetId || actingId) return;
    setActingId(row.id);
    try {
      await hubApproveWorkItem({
        workItemId: row.targetId,
        currentUserId,
        nonprofitId,
        reload: feed.reload,
      });
    } finally {
      setActingId(null);
    }
  };

  const reject = async (row: OrgActivityRow) => {
    if (!row.targetId || actingId) return;
    setActingId(row.id);
    try {
      await hubRejectWorkItem({
        workItemId: row.targetId,
        workItems: [],
        nonprofitId,
        currentUserId,
        currentMember,
        reload: feed.reload,
      });
    } finally {
      setActingId(null);
    }
  };

  if (detail) {
    return (
      <AuditDetailView detail={detail} onBack={() => setDetail(null)} setActiveTab={setActiveTab} />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={hubKickerStyle}>Who did what</span>
        <span style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
          every action by people and by Phil, with how it was approved
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: typography.base,
            color: HUB_TOKENS.muted,
            lineHeight: typography.loose,
          }}
        >
          Who did what across your workspace, with the output of each action. Showing activity on
          record.
        </p>
        <div
          role="group"
          aria-label="Filter activity"
          style={{
            display: 'inline-flex',
            gap: '0.25rem',
            padding: '0.25rem',
            borderRadius: radius.pill,
            background: 'rgba(26, 26, 23, 0.04)',
            border: `1px solid ${HUB_TOKENS.borderSubtle}`,
          }}
        >
          {FILTERS.map((entry) => {
            const active = filter === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(entry.id)}
                style={{
                  padding: '0.35rem 0.85rem',
                  borderRadius: radius.pill,
                  border: 'none',
                  background: active ? HUB_TOKENS.card : 'transparent',
                  color: active ? HUB_TOKENS.ink : HUB_TOKENS.muted,
                  fontFamily: typography.family,
                  fontSize: typography.sm,
                  fontWeight: active ? typography.extrabold : typography.semibold,
                  cursor: 'pointer',
                  boxShadow: active ? '0 1px 3px rgba(26, 26, 23, 0.10)' : 'none',
                }}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
      </div>

      {feed.error || failedDetail ? (
        <SurfaceState
          state="error"
          message={failedDetail ? 'Could not load that activity record. Try again.' : feed.error}
          retry={() => {
            if (failedDetail) void openDetail(failedDetail);
            else if (feed.rows.length && feed.hasMore) void feed.loadMore();
            else void feed.reload();
          }}
        />
      ) : null}

      {feed.loading ? (
        <div style={{ padding: '3rem 0', textAlign: 'center', color: HUB_TOKENS.muted }}>
          Gathering the activity record.
        </div>
      ) : feed.error && visibleRows.length === 0 ? null : visibleRows.length === 0 ? (
        <div style={{ padding: '3rem 0', textAlign: 'center', color: HUB_TOKENS.muted }}>
          {filter === 'pending'
            ? 'Nothing is waiting for your approval right now.'
            : 'No activity on record yet.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {visibleRows.map((row) => (
            <div
              key={`${row.source}-${row.id}`}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}
            >
              <AuditRow row={row} onOpen={(target) => void openDetail(target)} />
              {filter === 'pending' &&
              canManage &&
              row.status === 'pending_approval' &&
              row.targetId ? (
                <div style={{ display: 'flex', gap: '0.45rem', paddingLeft: '3rem' }}>
                  <MemoryActionButton
                    label={actingId === row.id ? 'Working.' : 'Approve & run'}
                    tone="success"
                    onClick={() => void approve(row)}
                  />
                  <MemoryActionButton
                    label="Not now"
                    tone="danger"
                    onClick={() => void reject(row)}
                  />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {detailLoading ? (
        <div style={{ fontSize: typography.sm, color: HUB_TOKENS.muted }}>Opening the record.</div>
      ) : null}

      {feed.hasMore && !feed.loading ? (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <MemoryActionButton
            label={feed.loadingMore ? 'Loading.' : 'Load more'}
            tone="neutral"
            onClick={() => void feed.loadMore()}
          />
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
          paddingTop: '0.75rem',
          borderTop: `1px solid ${HUB_TOKENS.borderSubtle}`,
        }}
      >
        <div>
          <div style={{ fontSize: typography.xs, fontWeight: typography.bold }}>
            Export this log
          </div>
          <div style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
            CSV with every action in the range, who approved it, and when.
          </div>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <DatePicker aria-label="Export from date" value={fromDate} onChange={setFromDate} />
          <span style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>to</span>
          <DatePicker aria-label="Export to date" value={toDate} onChange={setToDate} />
          <MemoryActionButton
            label="Export CSV"
            tone="neutral"
            onClick={() =>
              triggerDownload(
                buildAuditCsv(visibleRows, fromDate, toDate),
                `who-did-what-${nonprofitId}.csv`,
                'text/csv;charset=utf-8',
              )
            }
          />
        </div>
      </div>
    </div>
  );
}
