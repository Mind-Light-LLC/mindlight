/**
 * Expanded stencil models for Programs (`media-gallery`) and Board and team (`dossier-split`).
 */
import { useState } from 'react';
import type {
  DossierSplitModel,
  ExpandedStencilContext,
  MediaGalleryModel,
} from '@features/widgets';
import type { TeamMember } from '../../../types';
import {
  countText,
  plural,
  programsFace,
  shortDate,
  teamFace,
  type MemoryProgram,
} from '../../memoryFaces';
import { useMemoryPageData } from '../../memoryPageData';

const BOARD_ROLES = new Set(['board', 'board_chair', 'board_member']);
const GONE_STATUSES = new Set(['removed', 'inactive', 'left', 'declined']);

function memberDisplayName(member: TeamMember): string {
  const full = member.full_name?.trim() || member.profiles?.full_name?.trim();
  return full || 'Team member';
}

function roleGroup(member: TeamMember): 'board' | 'volunteer' | 'staff' {
  const r = (member.role ?? '').trim().toLowerCase();
  if (BOARD_ROLES.has(r)) return 'board';
  if (r === 'volunteer') return 'volunteer';
  return 'staff';
}

export function useProgramsExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useMemoryPageData();
  const [lens, setLens] = useState<'all' | 'active' | 'ended'>('all');
  const face = programsFace(data.programs.value);

  if (data.programs.state === 'loading') {
    return { loading: true, items: [], zeroLine: 'No programs on record yet.' };
  }
  if (data.programs.state === 'failed') {
    return {
      error: 'Could not load programs right now.',
      items: [],
      zeroLine: 'No programs on record yet.',
    };
  }

  const isRunning = (p: MemoryProgram) => (p.status ?? 'active').trim().toLowerCase() === 'active';
  const filtered = data.programs.value.filter((p) => {
    if (lens === 'active') return isRunning(p);
    if (lens === 'ended') return !isRunning(p);
    return true;
  });

  const isSummary = ctx.visibility === 'summary';
  const items: MediaGalleryModel['items'] = isSummary
    ? face
      ? [
          {
            id: 'summary-running',
            eyebrow: 'Active',
            title: 'Running programs',
            meta: face.when,
            metric: countText(face.running),
            action: { id: 'open-programs', label: 'Open Programs', tone: 'outline' },
          },
          {
            id: 'summary-ended',
            eyebrow: 'History',
            title: 'Ended, kept',
            meta: 'Historical record',
            metric: countText(face.ended),
            action: { id: 'open-programs', label: 'Open Programs', tone: 'outline' },
          },
        ]
      : []
    : filtered.map((prog, index) => {
        const active = isRunning(prog);
        const updated = shortDate(prog.updatedAt);
        return {
          id: `prog-${index}-${prog.name}`,
          eyebrow: active ? 'Running' : 'Ended, kept',
          title: prog.name,
          meta: updated ? `Updated ${updated}` : 'From Programs',
          metric: active ? 'Active' : 'Archived',
          action: { id: 'open-programs', label: 'Open Programs', tone: 'outline' },
        };
      });

  return {
    headline: face ? `${countText(face.running)} running` : undefined,
    statusPill: face && face.ended > 0 ? `${countText(face.ended)} ended` : undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'active', label: 'Running' },
        { id: 'ended', label: 'Ended, kept' },
      ],
    },
    headerActions: [{ id: 'open-programs', label: 'Edit in Programs', tone: 'primary' }],
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'active' || chipId === 'ended')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-programs') {
          data.edit('programs');
          ctx.collapse();
        }
      },
    },
    zeroLine: 'Programs you run, and the ones that ended, show up here.',
  };
}

export function useTeamExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useMemoryPageData();
  const [lens, setLens] = useState<'all' | 'board' | 'staff' | 'volunteer'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const face = teamFace(data.team.value);

  if (data.team.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Roster',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No one on the roster yet.',
    };
  }
  if (data.team.state === 'failed') {
    return {
      error: 'Could not load your roster right now.',
      listTitle: 'Roster',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No one on the roster yet.',
    };
  }

  const current = data.team.value.filter(
    (m) => !GONE_STATUSES.has((m.status ?? '').trim().toLowerCase()),
  );
  const isSummary = ctx.visibility === 'summary';

  if (isSummary) {
    const groups = face
      ? [
          { id: 'board', title: 'Board', sub: 'Governing members', badge: countText(face.board) },
          { id: 'staff', title: 'Staff', sub: 'Workspace team', badge: countText(face.staff) },
          {
            id: 'volunteer',
            title: 'Volunteers',
            sub: 'Active volunteers',
            badge: countText(face.volunteers),
          },
        ]
      : [];
    const activeGroup = groups.find((g) => g.id === selectedId) ?? groups[0] ?? null;
    return {
      headline: face
        ? `${countText(current.length)} ${plural(current.length, 'person', 'people')}`
        : undefined,
      headerActions: [{ id: 'open-team', label: 'Edit in Team', tone: 'primary' }],
      listTitle: 'Roster summary',
      items: groups,
      selectedId: activeGroup?.id ?? null,
      detail: activeGroup
        ? {
            eyebrow: 'Summary view',
            title: activeGroup.title,
            subtitle: 'Summary view hides individual roster names.',
            pairs: [
              { label: 'Count', value: activeGroup.badge },
              { label: 'Source', value: face?.when ?? 'From Team' },
            ],
            actions: [{ id: 'open-team', label: 'Open Team', tone: 'primary' }],
          }
        : null,
      handlers: {
        onSelectItem: setSelectedId,
        onAction: ({ actionId }) => {
          if (actionId === 'open-team') {
            data.edit('team');
            ctx.collapse();
          }
        },
      },
      zeroLine: 'No one on the roster yet.',
    };
  }

  const filtered = current.filter((m) => lens === 'all' || roleGroup(m) === lens);
  const items = filtered.map((m, idx) => {
    const id = m.id || m.profile_id || `member-${idx}`;
    const group = roleGroup(m);
    const badge = group === 'board' ? 'Board' : group === 'volunteer' ? 'Volunteer' : 'Staff';
    return {
      id,
      title: memberDisplayName(m),
      sub: m.role?.trim() || badge,
      badge,
    };
  });

  const activeIndex = Math.max(
    0,
    items.findIndex((i) => i.id === selectedId),
  );
  const activeItem = items[activeIndex] ?? null;
  const activeMember = filtered[activeIndex] ?? null;

  return {
    headline: face ? `${countText(face.board)} board` : undefined,
    statusPill: face ? `${countText(face.staff)} staff` : undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'board', label: 'Board' },
        { id: 'staff', label: 'Staff' },
        { id: 'volunteer', label: 'Volunteers' },
      ],
    },
    headerActions: [{ id: 'open-team', label: 'Edit in Team', tone: 'primary' }],
    listTitle: 'Board and team',
    items,
    selectedId: activeItem?.id ?? null,
    detail:
      activeItem && activeMember
        ? {
            eyebrow: activeItem.badge,
            title: activeItem.title,
            subtitle: activeMember.role?.trim() || 'Active roster member',
            pairs: [
              { label: 'Role', value: activeMember.role?.trim() || activeItem.badge },
              { label: 'Status', value: activeMember.status?.trim() || 'Active' },
              { label: 'Source', value: face?.when ?? 'From Team' },
            ],
            actions: [{ id: 'open-team', label: 'Edit in Team', tone: 'primary' }],
          }
        : null,
    handlers: {
      onSelectItem: setSelectedId,
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'board' || chipId === 'staff' || chipId === 'volunteer')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-team') {
          data.edit('team');
          ctx.collapse();
        }
      },
    },
    zeroLine: 'Who governs, who works here, and who volunteers show up here.',
  };
}
