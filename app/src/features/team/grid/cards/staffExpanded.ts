/**
 * Expanded stencil hook for Team's `staff` (`creator-studio`) card. Reads live workspace
 * staff roster and pending invitations, and routes invitation cancellation through
 * `teamApi.cancelInvite` with confirmation.
 */
import { useCallback, useMemo, useState } from 'react';
import { teamApi } from '@api';
import {
  clampStencilText,
  type CreatorStudioModel,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import { canDecideRoutedWork, effectiveOperatorRole } from '@lib/operatorRole';
import { openPhilTeamWorkspaceSetup } from '../../utils/openPhilTeamWorkspaceSetup';
import { pendingInvitesOf, staffOf } from '../data/teamPageData';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { useTeamPageDoors } from './coreCards';
import { plural } from './faceModel';
import { STAFF_EMPTY } from './teamEmptyCopy';

type StaffFilter = 'active' | 'approvers' | 'invites';

function memberDisplayName(member: {
  profiles?: { full_name?: string | null } | null;
  full_name?: string | null;
}): string {
  const n = member.profiles?.full_name?.trim() || member.full_name?.trim();
  return n || 'Teammate';
}

export function useStaffExpandedModel(ctx: ExpandedStencilContext): CreatorStudioModel {
  const data = useTeamPageData();
  const doors = useTeamPageDoors();
  const [filter, setFilter] = useState<StaffFilter>('active');
  const [inviteRole, setInviteRole] = useState<'staff' | 'approver' | 'admin'>('staff');
  const [selectedId, setSelectedId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { active, listed } = useMemo(() => staffOf(data.team), [data.team]);
  const approvers = useMemo(
    () =>
      active.filter((m) => Boolean(m.profile_id) && canDecideRoutedWork(effectiveOperatorRole(m))),
    [active],
  );
  const pendingInvites = useMemo(() => pendingInvitesOf(data.invitations), [data.invitations]);
  const summaryOnly = ctx.visibility === 'summary';

  const rosterOptions = useMemo(() => {
    if (summaryOnly) return [];
    if (filter === 'invites') {
      return pendingInvites.slice(0, 6).map((inv) => ({
        id: `invite:${inv.id}`,
        label: clampStencilText(inv.email || 'Pending invite', 'chip'),
      }));
    }
    const list = filter === 'approvers' ? approvers : active;
    return list.slice(0, 6).map((m) => ({
      id: `member:${m.id}`,
      label: clampStencilText(memberDisplayName(m), 'chip'),
    }));
  }, [active, approvers, filter, pendingInvites, summaryOnly]);

  const effectiveSelectedId =
    selectedId && rosterOptions.some((o) => o.id === selectedId)
      ? selectedId
      : (rosterOptions[0]?.id ?? '');

  const selectedInvite = effectiveSelectedId.startsWith('invite:')
    ? (pendingInvites.find((inv) => `invite:${inv.id}` === effectiveSelectedId) ?? null)
    : null;
  const selectedMember = effectiveSelectedId.startsWith('member:')
    ? (active.find((m) => `member:${m.id}` === effectiveSelectedId) ?? null)
    : null;

  const handleSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens' || event.groupId === 'roster_view') {
      setFilter(event.chipId as StaffFilter);
      setSelectedId('');
    } else if (event.groupId === 'invite_role') {
      setInviteRole(event.chipId as 'staff' | 'approver' | 'admin');
    } else if (event.groupId === 'person') {
      setSelectedId(event.chipId);
    }
  }, []);

  const handleAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'open_routing') {
        ctx.open('routing');
        return;
      }
      if (event.actionId === 'ask_phil_roster') {
        openPhilTeamWorkspaceSetup('roster', {
          nonprofitName: doors.nonprofit.name ?? null,
          activeTeammates: active.length,
          pendingInvites: pendingInvites.length,
          roleGaps: listed.length,
        });
        ctx.collapse();
        return;
      }
      if (event.actionId === 'cancel_invite' && selectedInvite && !busy) {
        setBusy(true);
        setActionError(null);
        const { error } = await teamApi.cancelInvite(selectedInvite.id);
        setBusy(false);
        if (error) {
          setActionError(error.message || 'Could not cancel that invitation.');
          return;
        }
        doors.onRefresh();
        ctx.onDataMutated?.(['staff']);
      }
    },
    [active.length, busy, ctx, doors, listed.length, pendingInvites.length, selectedInvite],
  );

  const fields: CreatorStudioModel['fields'] = [
    {
      id: 'roster_view',
      label: 'Roster view',
      options: [
        { id: 'active', label: `Active (${active.length})` },
        { id: 'approvers', label: `Approvers (${approvers.length})` },
        { id: 'invites', label: `Pending (${pendingInvites.length})` },
      ],
      activeId: filter,
    },
    ...(rosterOptions.length > 0
      ? [
          {
            id: 'person',
            label: filter === 'invites' ? 'Pending invitation' : 'Teammate',
            options: rosterOptions,
            activeId: effectiveSelectedId,
          },
        ]
      : []),
    {
      id: 'invite_role',
      label: 'Default invite role',
      options: [
        { id: 'staff', label: 'Staff' },
        { id: 'approver', label: 'Approver' },
        { id: 'admin', label: 'Admin' },
      ],
      activeId: inviteRole,
    },
  ];

  const preview: CreatorStudioModel['preview'] = summaryOnly
    ? {
        tag: 'Summary view',
        title: `${active.length} active ${plural(active.length, 'teammate', 'teammates')}`,
        subtitle: 'Individual names, emails, and invitations are hidden at summary visibility.',
        facts: [
          { label: 'Active staff', value: `${active.length}` },
          { label: 'Can approve', value: `${approvers.length}` },
          { label: 'Pending invites', value: `${pendingInvites.length}` },
          { label: 'Listed without login', value: `${listed.length}` },
        ],
      }
    : selectedInvite
      ? {
          tag: 'Pending invite',
          title: selectedInvite.email || 'Pending invitation',
          subtitle: `Invited as ${selectedInvite.role || 'staff'}. Waiting for acceptance.`,
          facts: [
            { label: 'Status', value: selectedInvite.status || 'pending' },
            { label: 'Role', value: selectedInvite.role || 'staff' },
            { label: 'Active staff', value: `${active.length}` },
            { label: 'Pending invites', value: `${pendingInvites.length}` },
          ],
        }
      : selectedMember
        ? {
            tag: effectiveOperatorRole(selectedMember) ?? selectedMember.role ?? 'staff',
            title: memberDisplayName(selectedMember),
            subtitle: selectedMember.job_title?.trim() || 'Active organization teammate.',
            facts: [
              { label: 'Role', value: effectiveOperatorRole(selectedMember) ?? 'staff' },
              {
                label: 'Approval authority',
                value:
                  Boolean(selectedMember.profile_id) &&
                  canDecideRoutedWork(effectiveOperatorRole(selectedMember))
                    ? 'Can approve'
                    : 'Below approval floor',
              },
              { label: 'Active staff', value: `${active.length}` },
              { label: 'Pending invites', value: `${pendingInvites.length}` },
            ],
          }
        : {
            tag: `Invite as ${inviteRole}`,
            title: doors.nonprofit.name?.trim() || 'Team roster',
            subtitle:
              'Review active roles, check approval floors, or draft new invitations with Phil.',
            facts: [
              { label: 'Active staff', value: `${active.length}` },
              { label: 'Can approve', value: `${approvers.length}` },
              { label: 'Pending invites', value: `${pendingInvites.length}` },
              { label: 'Listed without login', value: `${listed.length}` },
            ],
          };

  const actions: ExpandedAction[] = summaryOnly
    ? []
    : [
        { id: 'ask_phil_roster', label: 'Invite with Phil', tone: 'primary' },
        { id: 'open_routing', label: 'Approval routing', tone: 'outline' },
        ...(selectedInvite && doors.isOwner
          ? [
              {
                id: 'cancel_invite',
                label: 'Cancel invite',
                tone: 'outline' as const,
                disabled: busy,
                confirm: {
                  prompt: `Cancel the pending invitation for ${selectedInvite.email || 'this person'}?`,
                  confirmLabel: 'Cancel invite',
                },
              },
            ]
          : []),
      ];

  return {
    headline: `${active.length}`,
    statusPill:
      pendingInvites.length > 0
        ? `${pendingInvites.length} ${plural(pendingInvites.length, 'invite', 'invites')}`
        : `${approvers.length} can approve`,
    error: actionError ?? undefined,
    fields,
    preview,
    actions,
    handlers: {
      onSelectChip: handleSelectChip,
      onAction: handleAction,
    },
    zeroLine: STAFF_EMPTY.title,
  };
}
