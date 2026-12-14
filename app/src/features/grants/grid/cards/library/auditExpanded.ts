/**
 * Expanded `dossier-split` model for the Audit log card (`audit`).
 * Reads org-wide append-only grant audit events via `useGrantAuditRead`, supports
 * event type filters, CSV export (`buildAuditEventsCsv` + `downloadCsvFile`), and
 * Governance Attestation briefs in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import type { AuditEvent } from '@api';
import type { DossierSplitModel, ExpandedAction, ExpandedStencilContext } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { applicationTitle } from '../../../workspace-v2/portfolio/applicationDisplay';
import { EVENT_TYPE_LABELS } from '../../../workspace-v2/portfolio/audit/OrgAuditRow';
import { useGrantAuditRead } from './libraryReads';
import {
  buildAuditEventsCsv,
  buildGovernanceAttestationDraft,
  downloadCsvFile,
  launchLibrarySidePortalDraft,
} from './librarySidePortal';

type AuditFilter = 'all' | 'approvals' | 'submissions' | 'edits';

const FILTER_LABELS: Record<AuditFilter, string> = {
  all: 'All',
  approvals: 'Approvals',
  submissions: 'Submissions',
  edits: 'Edits',
};

function matchesFilter(event: AuditEvent, filter: AuditFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'approvals') return event.eventType === 'approval';
  if (filter === 'submissions') return event.eventType === 'export';
  return event.eventType === 'edit' || event.eventType === 'draft';
}

function shortDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toISOString().slice(0, 10);
}

export function useAuditExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useGrantsPageData();
  const auditRead = useGrantAuditRead(data.nonprofitId);
  const summaryOnly = ctx.visibility === 'summary';

  const [filter, setFilter] = useState<AuditFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exported, setExported] = useState(false);

  const filtered = useMemo(
    () => auditRead.events.filter((ev) => matchesFilter(ev, filter)),
    [auditRead.events, filter],
  );

  const appById = useMemo(
    () => new Map(data.applications.map((row) => [row.id, row])),
    [data.applications],
  );

  const activeEvent = useMemo(() => {
    const id = selectedId ?? filtered[0]?.id ?? null;
    return filtered.find((ev) => ev.id === id) ?? filtered[0] ?? null;
  }, [filtered, selectedId]);

  const items: DossierSplitModel['items'] = filtered.slice(0, 20).map((ev) => {
    const typeLabel = EVENT_TYPE_LABELS[ev.eventType] ?? ev.eventType;
    const appRow = appById.get(ev.applicationId);
    const appName = appRow ? applicationTitle(appRow) : `Grant ${ev.applicationId.slice(0, 8)}`;
    return {
      id: ev.id,
      title: summaryOnly ? typeLabel : ev.summary,
      sub: summaryOnly ? shortDate(ev.createdAt) : `${appName} · ${shortDate(ev.createdAt)}`,
      badge: typeLabel,
    };
  });

  const detail: DossierSplitModel['detail'] = activeEvent
    ? (() => {
        const typeLabel = EVENT_TYPE_LABELS[activeEvent.eventType] ?? activeEvent.eventType;
        const appRow = appById.get(activeEvent.applicationId);
        const appName = appRow
          ? applicationTitle(appRow)
          : `Application ${activeEvent.applicationId.slice(0, 8)}`;
        const actions: ExpandedAction[] = [];
        if (!summaryOnly) {
          actions.push({
            id: 'attestation',
            label: 'Governance brief',
            tone: 'primary',
          });
        }
        return {
          eyebrow: typeLabel,
          title: summaryOnly ? `${typeLabel} event` : appName,
          subtitle: summaryOnly ? 'Append-only governance record.' : activeEvent.summary,
          pairs: [
            { label: 'Event type', value: typeLabel },
            { label: 'Recorded', value: shortDate(activeEvent.createdAt) },
            {
              label: 'Actor',
              value: summaryOnly
                ? 'Recorded'
                : activeEvent.actorId
                  ? activeEvent.actorId.slice(0, 12)
                  : 'System',
            },
            { label: 'Event ID', value: activeEvent.id.slice(0, 8) },
          ],
          actions,
        };
      })()
    : null;

  const headerActions: ExpandedAction[] = [];
  if (!summaryOnly && filtered.length > 0) {
    headerActions.push({
      id: 'export-csv',
      label: exported ? 'CSV exported' : 'Export CSV',
      tone: exported ? 'done' : 'outline',
    });
  }

  return {
    headline: `${filtered.length} events`,
    statusPill: 'Append-only',
    loading: auditRead.state === 'loading',
    error: auditRead.state === 'failed' ? 'Could not load grant audit events.' : undefined,
    zeroLine: 'No grant audit events recorded yet.',
    lens: {
      activeId: filter,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'approvals', label: 'Approvals' },
        { id: 'submissions', label: 'Submissions' },
        { id: 'edits', label: 'Edits' },
      ],
    },
    headerActions,
    listTitle: 'Audit log',
    items,
    selectedId: activeEvent?.id ?? null,
    detail,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') {
          setFilter(chipId as AuditFilter);
          setExported(false);
        }
      },
      onSelectItem: (itemId) => setSelectedId(itemId),
      onAction: ({ actionId }) => {
        if (summaryOnly) return;
        if (actionId === 'export-csv') {
          const csv = buildAuditEventsCsv(filtered, data.applications);
          downloadCsvFile('grant-governance-audit.csv', csv);
          setExported(true);
          return;
        }
        if (actionId === 'attestation') {
          launchLibrarySidePortalDraft(
            buildGovernanceAttestationDraft({
              nonprofitId: data.nonprofitId,
              filterLabel: FILTER_LABELS[filter],
              events: filtered,
              applications: data.applications,
            }),
            ctx.collapse,
          );
        }
      },
    },
  };
}
