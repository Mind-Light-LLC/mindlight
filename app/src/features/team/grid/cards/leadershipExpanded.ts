/**
 * Expanded stencil hook for Team's `leadership` (`dossier-split`) card. Reads chief
 * executive and board chair facts from `leadershipFace` and routes edits to Settings.
 */
import { useCallback, useState } from 'react';
import type {
  DossierSplitModel,
  ExpandedActionEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { SETTINGS_ORG_PROFILE_TAB, useTeamPageDoors } from './coreCards';
import { humanizeSourceSystem, leadershipFace, type LeadershipHolder } from './leadershipFace';
import { LEADERSHIP_EMPTY_CARD, LEADERSHIP_HIDDEN, leadershipPopupCopy } from './teamEmptyCopy';

function formatHolderStatus(holder: LeadershipHolder | null): string {
  if (!holder) return 'Not on record';
  return holder.confirmed ? 'Confirmed' : `From ${humanizeSourceSystem(holder.sourceSystem)}`;
}

export function useLeadershipExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useTeamPageData();
  const doors = useTeamPageDoors();
  const face = leadershipFace(data);
  const [selectedRole, setSelectedRole] = useState<string | null>(ctx.initialFilter?.item ?? null);

  const handleAction = useCallback(
    (event: ExpandedActionEvent) => {
      if (event.actionId === 'edit_settings') {
        ctx.collapse();
        doors.onNavigateTab(SETTINGS_ORG_PROFILE_TAB);
      }
    },
    [ctx, doors],
  );

  if (face.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Leadership seats',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: LEADERSHIP_EMPTY_CARD.message ?? 'No seats on record.',
    };
  }
  if (face.state === 'failed') {
    return {
      error: face.sentence,
      listTitle: 'Leadership seats',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: LEADERSHIP_EMPTY_CARD.message ?? 'No seats on record.',
    };
  }
  if (face.state === 'hidden') {
    return {
      listTitle: 'Leadership seats',
      items: [],
      selectedId: null,
      detail: null,
      headerActions: [{ id: 'edit_settings', label: 'Edit in Settings', tone: 'outline' }],
      handlers: { onAction: handleAction },
      zeroLine: LEADERSHIP_HIDDEN.message ?? leadershipPopupCopy(face),
    };
  }
  if (face.state === 'empty') {
    return {
      listTitle: 'Leadership seats',
      items: [],
      selectedId: null,
      detail: null,
      headerActions: [{ id: 'edit_settings', label: 'Edit in Settings', tone: 'primary' }],
      handlers: { onAction: handleAction },
      zeroLine: LEADERSHIP_EMPTY_CARD.message ?? 'No seats on record.',
    };
  }

  const summaryOnly = ctx.visibility === 'summary';
  const activeId =
    selectedRole && face.seats.some((s) => s.role === selectedRole)
      ? selectedRole
      : (face.seats[0]?.role ?? null);
  const activeSeat = face.seats.find((s) => s.role === activeId) ?? null;

  return {
    headline: `${face.onRecord.value} of ${face.onRecord.of}`,
    statusPill: face.onRecord.value === face.onRecord.of ? 'Complete' : 'Seat open',
    headerActions: [{ id: 'edit_settings', label: 'Edit in Settings', tone: 'outline' }],
    listTitle: 'Leadership seats',
    items: face.seats.map((seat) => ({
      id: seat.role,
      title: seat.label,
      sub: summaryOnly
        ? seat.holder
          ? 'Recorded'
          : 'Not on record'
        : (seat.holder?.name ?? 'Not on record'),
      badge: seat.holder ? (seat.holder.confirmed ? 'Confirmed' : 'Unconfirmed') : 'Open',
    })),
    selectedId: activeId,
    detail: activeSeat
      ? {
          eyebrow: 'Organization record',
          title: activeSeat.label,
          subtitle: summaryOnly
            ? 'Individual officer names are hidden at summary visibility.'
            : activeSeat.holder
              ? `${activeSeat.holder.name} · ${formatHolderStatus(activeSeat.holder)}`
              : 'No person is recorded for this seat yet.',
          pairs: summaryOnly
            ? [
                { label: 'Seat', value: activeSeat.label },
                { label: 'Status', value: activeSeat.holder ? 'Filled' : 'Open' },
              ]
            : [
                { label: 'Holder', value: activeSeat.holder?.name ?? 'Not on record' },
                {
                  label: 'Since',
                  value: activeSeat.holder?.since ? activeSeat.holder.since.slice(0, 4) : 'Unknown',
                },
                { label: 'Source', value: formatHolderStatus(activeSeat.holder) },
              ],
          actions: [{ id: 'edit_settings', label: 'Edit in Settings', tone: 'primary' }],
        }
      : null,
    handlers: {
      onSelectItem: setSelectedRole,
      onAction: handleAction,
    },
    zeroLine: LEADERSHIP_EMPTY_CARD.message ?? 'No seats on record.',
  };
}
