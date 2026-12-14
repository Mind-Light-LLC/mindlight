/**
 * Expanded stencil hook for Team's `opportunities` (`creator-studio`) card. Reads live
 * shifts from `volunteerOpportunitiesApi.list` and previews the public volunteer sign-up link.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { volunteerOpportunitiesApi } from '@api';
import { displayVolunteerSignupUrl } from '@features/volunteer-public';
import {
  clampStencilText,
  type CreatorStudioModel,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import { slugifyOrgName } from '@lib/publicProfileRoutes';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { useTeamPageDoors } from './coreCards';
import { plural } from './faceModel';

interface OpportunityItem {
  id: string;
  title: string;
  status: string;
  location: string;
  spots: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function normalizeOpportunity(raw: unknown, index: number): OpportunityItem {
  const row = asRecord(raw);
  const id = typeof row.id === 'string' && row.id ? row.id : `opp-${index}`;
  const title =
    (typeof row.title === 'string' && row.title.trim()) ||
    (typeof row.name === 'string' && row.name.trim()) ||
    'Volunteer opportunity';
  const status = typeof row.status === 'string' && row.status.trim() ? row.status : 'open';
  const location =
    typeof row.location === 'string' && row.location.trim() ? row.location : 'In person or remote';
  const needed = typeof row.volunteers_needed === 'number' ? row.volunteers_needed : null;
  const filled = typeof row.volunteers_signed_up === 'number' ? row.volunteers_signed_up : null;
  const spots = needed !== null ? `${filled ?? 0} of ${needed} filled` : 'Open capacity';
  return { id, title, status, location, spots };
}

export function useOpportunitiesExpandedModel(ctx: ExpandedStencilContext): CreatorStudioModel {
  const data = useTeamPageData();
  const doors = useTeamPageDoors();
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'filled'>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!data.nonprofitId || ctx.visibility === 'summary') return undefined;
    let live = true;
    setLoading(true);
    Promise.resolve(volunteerOpportunitiesApi.list(data.nonprofitId))
      .then((res) => {
        if (!live) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setOpportunities(rows.map((r, i) => normalizeOpportunity(r, i)));
      })
      .catch(() => {
        if (!live) return;
        setOpportunities([]);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [ctx.visibility, data.nonprofitId]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return opportunities;
    return opportunities.filter((o) => o.status.toLowerCase() === statusFilter);
  }, [opportunities, statusFilter]);

  const effectiveId =
    selectedId && filtered.some((o) => o.id === selectedId) ? selectedId : (filtered[0]?.id ?? '');
  const active = filtered.find((o) => o.id === effectiveId) ?? null;

  const orgSlug = slugifyOrgName(doors.nonprofit.name ?? 'organization');
  const signupUrl = displayVolunteerSignupUrl(orgSlug);
  const summaryOnly = ctx.visibility === 'summary';

  const handleSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'status') {
      setStatusFilter(event.chipId as 'all' | 'open' | 'filled');
      setSelectedId('');
    } else if (event.groupId === 'role') {
      setSelectedId(event.chipId);
    }
  }, []);

  const handleAction = useCallback(
    (event: ExpandedActionEvent) => {
      if (event.actionId === 'open_volunteers') {
        ctx.open('volunteers');
      } else if (event.actionId === 'ask_phil_shift') {
        window.dispatchEvent(
          new CustomEvent('open-phil', {
            detail: {
              prompt: 'Draft a new volunteer opportunity with shifts and role details.',
            },
          }),
        );
        ctx.collapse();
      }
    },
    [ctx],
  );

  if (loading && opportunities.length === 0) {
    return {
      loading: true,
      fields: [],
      preview: { tag: 'Opportunities', title: 'Loading shifts', subtitle: '', facts: [] },
      actions: [],
      zeroLine: 'No volunteer opportunities posted yet.',
    };
  }

  return {
    headline: `${opportunities.length}`,
    statusPill: `${opportunities.filter((o) => o.status.toLowerCase() === 'open').length} open`,
    fields: [
      {
        id: 'status',
        label: 'Shift status',
        options: [
          { id: 'all', label: 'All shifts' },
          { id: 'open', label: 'Open' },
          { id: 'filled', label: 'Filled' },
        ],
        activeId: statusFilter,
      },
      ...(!summaryOnly && filtered.length > 0
        ? [
            {
              id: 'role',
              label: 'Opportunity',
              options: filtered.slice(0, 6).map((o) => ({
                id: o.id,
                label: clampStencilText(o.title, 'chip'),
              })),
              activeId: effectiveId,
            },
          ]
        : []),
    ],
    preview: summaryOnly
      ? {
          tag: 'Summary view',
          title: `${opportunities.length} volunteer ${plural(opportunities.length, 'opportunity', 'opportunities')}`,
          subtitle: 'Role descriptions and shift schedules are hidden at summary visibility.',
          facts: [
            { label: 'Total roles', value: `${opportunities.length}` },
            { label: 'Sign-up page', value: signupUrl },
          ],
        }
      : active
        ? {
            tag: active.status,
            title: active.title,
            subtitle: active.location,
            facts: [
              { label: 'Capacity', value: active.spots },
              { label: 'Status', value: active.status },
              { label: 'Sign-up link', value: signupUrl },
            ],
          }
        : {
            tag: 'Public sign-up',
            title: doors.nonprofit.name?.trim() || 'Volunteer opportunities',
            subtitle: 'Post a shift or share your public volunteer sign-up link.',
            facts: [
              { label: 'Open roles', value: `${opportunities.length}` },
              { label: 'Sign-up link', value: signupUrl },
            ],
          },
    actions: summaryOnly
      ? []
      : [
          { id: 'ask_phil_shift', label: 'Draft shift with Phil', tone: 'primary' },
          { id: 'open_volunteers', label: 'View volunteers', tone: 'outline' },
        ],
    handlers: {
      onSelectChip: handleSelectChip,
      onAction: handleAction,
    },
    zeroLine: 'No volunteer opportunities posted yet.',
  };
}
