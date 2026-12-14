/**
 * Expanded stencil hook for Team's `volunteers` (`dossier-split`) card. Combines active
 * workspace volunteer seats with community volunteer rows from `teamApi.listVolunteers`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { teamApi } from '@api';
import {
  clampStencilText,
  type DossierSplitModel,
  type ExpandedActionEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { useTeamPageDoors } from './coreCards';
import { plural } from './faceModel';

const VOLUNTEER_SEAT_ROLES: ReadonlySet<string> = new Set(['volunteer', 'intern']);

interface CommunityVolunteerRecord {
  id: string;
  name: string;
  status: string;
  role: string;
  hours: number | null;
  source: 'workspace' | 'community';
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function normalizeCommunityVolunteer(raw: unknown, index: number): CommunityVolunteerRecord {
  const row = asRecord(raw);
  const id = typeof row.id === 'string' && row.id ? row.id : `community-${index}`;
  const name =
    (typeof row.name === 'string' && row.name.trim()) ||
    (typeof row.full_name === 'string' && row.full_name.trim()) ||
    (typeof row.email === 'string' && row.email.trim()) ||
    'Community volunteer';
  const status = typeof row.status === 'string' && row.status.trim() ? row.status : 'active';
  const role = typeof row.role === 'string' && row.role.trim() ? row.role : 'Volunteer';
  const hoursRaw = row.total_hours ?? row.hours_logged ?? row.hours;
  const hours = typeof hoursRaw === 'number' && Number.isFinite(hoursRaw) ? hoursRaw : null;
  return { id, name, status, role, hours, source: 'community' };
}

export function useVolunteersExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useTeamPageData();
  const doors = useTeamPageDoors();
  const [lens, setLens] = useState<'all' | 'workspace' | 'community'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const [fetched, setFetched] = useState<CommunityVolunteerRecord[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!data.nonprofitId || ctx.visibility === 'summary') return undefined;
    let live = true;
    setLoading(true);
    Promise.resolve(teamApi.listVolunteers(data.nonprofitId))
      .then((res) => {
        if (!live) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setFetched(rows.map((row, idx) => normalizeCommunityVolunteer(row, idx)));
      })
      .catch(() => {
        if (!live) return;
        setFetched([]);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [ctx.visibility, data.nonprofitId]);

  const workspaceSeats = useMemo<CommunityVolunteerRecord[]>(
    () =>
      data.team
        .filter((m) => m.status === 'active' && VOLUNTEER_SEAT_ROLES.has(m.role ?? ''))
        .map((m) => ({
          id: `seat:${m.id}`,
          name: m.profiles?.full_name?.trim() || m.full_name?.trim() || 'Workspace volunteer',
          status: m.status ?? 'active',
          role: m.role ?? 'volunteer',
          hours: null,
          source: 'workspace',
        })),
    [data.team],
  );

  const communityRows = useMemo<CommunityVolunteerRecord[]>(() => {
    if (fetched !== null) return fetched;
    return doors.volunteers.map((raw, idx) => normalizeCommunityVolunteer(raw, idx));
  }, [doors.volunteers, fetched]);

  const combined = useMemo(() => {
    if (lens === 'workspace') return workspaceSeats;
    if (lens === 'community') return communityRows;
    return [...workspaceSeats, ...communityRows];
  }, [communityRows, lens, workspaceSeats]);

  const handleAction = useCallback(
    (event: ExpandedActionEvent) => {
      if (event.actionId === 'open_opportunities') {
        ctx.open('opportunities');
      } else if (event.actionId === 'ask_phil_volunteers') {
        window.dispatchEvent(
          new CustomEvent('open-phil', {
            detail: {
              prompt: 'Help me invite a volunteer and log volunteer hours on our Team page.',
            },
          }),
        );
        ctx.collapse();
      }
    },
    [ctx],
  );

  if (loading && combined.length === 0) {
    return {
      loading: true,
      listTitle: 'Volunteers',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No volunteers recorded yet.',
    };
  }

  if (ctx.visibility === 'summary') {
    const summaryItems = [
      {
        id: 'workspace-seats',
        title: 'Workspace volunteer seats',
        sub: 'Active volunteer and intern accounts',
        badge: `${workspaceSeats.length}`,
      },
      {
        id: 'community-roster',
        title: 'Community volunteers',
        sub: 'Recorded outside workspace seats',
        badge: `${communityRows.length}`,
      },
    ];
    return {
      headline: `${workspaceSeats.length + communityRows.length}`,
      statusPill: 'Totals only',
      listTitle: 'Volunteer totals',
      items: summaryItems,
      selectedId: summaryItems[0].id,
      detail: {
        eyebrow: 'Summary view',
        title: 'Totals only',
        subtitle:
          'Individual volunteer names and contact details are hidden at summary visibility.',
        pairs: [
          { label: 'Workspace seats', value: `${workspaceSeats.length}` },
          { label: 'Community roster', value: `${communityRows.length}` },
        ],
        actions: [],
      },
      zeroLine: 'No volunteers recorded yet.',
    };
  }

  const activeId =
    selectedId && combined.some((v) => v.id === selectedId)
      ? selectedId
      : (combined[0]?.id ?? null);
  const active = combined.find((v) => v.id === activeId) ?? null;

  return {
    headline: `${combined.length}`,
    statusPill: `${workspaceSeats.length} workspace ${plural(workspaceSeats.length, 'seat', 'seats')}`,
    lens: {
      chips: [
        { id: 'all', label: 'All volunteers' },
        { id: 'workspace', label: 'Workspace seats' },
        { id: 'community', label: 'Community roster' },
      ],
      activeId: lens,
    },
    headerActions: [
      { id: 'open_opportunities', label: 'Opportunities', tone: 'quiet' },
      { id: 'ask_phil_volunteers', label: 'Invite with Phil', tone: 'primary' },
    ],
    listTitle: `Volunteers (${combined.length})`,
    items: combined.map((vol) => ({
      id: vol.id,
      title: clampStencilText(vol.name, 'rowTitle'),
      sub: clampStencilText(vol.role, 'rowTitle'),
      badge: vol.source === 'workspace' ? 'Seat' : 'Community',
    })),
    selectedId: activeId,
    detail: active
      ? {
          eyebrow: active.source === 'workspace' ? 'Workspace seat' : 'Community volunteer',
          title: active.name,
          subtitle: `${active.role} · ${active.status}`,
          pairs: [
            {
              label: 'Source',
              value: active.source === 'workspace' ? 'Workspace seat' : 'Community roster',
            },
            { label: 'Role', value: active.role },
            { label: 'Status', value: active.status },
            {
              label: 'Logged hours',
              value: active.hours !== null ? `${active.hours} hrs` : 'Not recorded',
            },
          ],
          actions: [
            { id: 'open_opportunities', label: 'View opportunities', tone: 'outline' },
            { id: 'ask_phil_volunteers', label: 'Invite with Phil', tone: 'primary' },
          ],
        }
      : null,
    handlers: {
      onSelectChip: (e) => {
        if (e.groupId === 'lens') setLens(e.chipId as 'all' | 'workspace' | 'community');
      },
      onSelectItem: setSelectedId,
      onAction: handleAction,
    },
    zeroLine: 'No volunteers recorded yet. Invite a volunteer or post an opportunity to begin.',
  };
}
