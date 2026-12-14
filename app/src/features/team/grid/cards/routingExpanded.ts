/**
 * Expanded stencil hook for Team's `routing` (`kanban-board`) card. Reads live capability
 * routes from `useTeamPageData` and saves route updates through `capabilityRoutesApi.save`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { capabilityRoutesApi } from '@api';
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedStencilContext,
  type KanbanBoardModel,
} from '@features/widgets';
import {
  ROUTED_CAPABILITIES,
  canEditRouting,
  lastSavedAt,
  routesFromRows,
  rowsFromRoutes,
  seatsForTable,
  seatsFromTeam,
  seatsNeedingAPerson,
  type RouteRowState,
  type Seat,
} from '../../internal/components/routing/routingModel';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { ROUTING_EMPTY } from './teamEmptyCopy';

function seatLabel(row: RouteRowState, seats: ReadonlyMap<string, Seat>): string {
  if (!row.requiresApproval) return 'Owner signs';
  const seat = row.approverSeatId ? seats.get(row.approverSeatId) : undefined;
  if (!seat?.personName) return 'Seat vacant';
  return seat.canDecide ? seat.personName : `${seat.personName} (below floor)`;
}

export function useRoutingExpandedModel(ctx: ExpandedStencilContext): KanbanBoardModel {
  const data = useTeamPageData();
  const [rows, setRows] = useState<RouteRowState[]>(() =>
    data.routing ? rowsFromRoutes(data.routing.routes) : [],
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<'status' | 'group'>('status');

  useEffect(() => {
    if (!data.routing) return;
    setRows(rowsFromRoutes(data.routing.routes));
    setDirty(false);
  }, [data.routing]);

  const canEdit = canEditRouting(data.team, data.userId);
  const seats = useMemo(
    () =>
      seatsForTable(data.nonprofitId, data.team, {
        positions: data.routing?.positions ?? [],
        assignments: data.routing?.assignments ?? [],
      }),
    [data.nonprofitId, data.routing, data.team],
  );
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const eligibleSeats = useMemo(
    () => seats.filter((s) => Boolean(s.personName) && s.canDecide),
    [seats],
  );

  const handleSelectItem = useCallback(
    (routeKey: string) => {
      if (!canEdit || ctx.readOnlyActor || ctx.visibility === 'summary') return;
      setRows((prev) =>
        prev.map((row) => {
          if (row.key !== routeKey) return row;
          if (!row.requiresApproval) {
            return {
              ...row,
              requiresApproval: true,
              approverSeatId: eligibleSeats[0]?.id ?? null,
            };
          }
          const idx = eligibleSeats.findIndex((s) => s.id === row.approverSeatId);
          if (idx >= 0 && idx + 1 < eligibleSeats.length) {
            return { ...row, approverSeatId: eligibleSeats[idx + 1].id };
          }
          if (idx < 0 && eligibleSeats.length > 0) {
            return { ...row, approverSeatId: eligibleSeats[0].id };
          }
          return { ...row, requiresApproval: false, approverSeatId: null };
        }),
      );
      setDirty(true);
    },
    [canEdit, ctx.readOnlyActor, ctx.visibility, eligibleSeats],
  );

  const handleAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'open_staff') {
        ctx.open('staff');
        return;
      }
      if (event.actionId !== 'save_routing' || !canEdit || saving || !dirty) return;
      setSaving(true);
      setSaveError(null);
      const { positions, assignments } = seatsFromTeam(data.nonprofitId, data.team);
      const { error } = await capabilityRoutesApi.save({
        nonprofitId: data.nonprofitId,
        positions,
        assignments,
        routes: routesFromRows(data.nonprofitId, rows),
      });
      setSaving(false);
      if (error) {
        setSaveError(error.message || 'Could not save routing.');
        return;
      }
      setDirty(false);
      data.retry();
      ctx.onDataMutated?.(['routing']);
    },
    [canEdit, ctx, data, dirty, rows, saving],
  );

  if (data.reads.routing.state === 'loading') {
    return { loading: true, lanes: [], zeroLine: ROUTING_EMPTY.message ?? 'No routing yet.' };
  }
  if (data.reads.routing.state === 'failed' || !data.routing) {
    return {
      error: data.reads.routing.error ?? 'Could not load routing.',
      lanes: [],
      zeroLine: ROUTING_EMPTY.message ?? 'No routing yet.',
    };
  }

  const needsPerson = seatsNeedingAPerson(rows, seats);
  const capByKey = new Map(ROUTED_CAPABILITIES.map((c) => [c.key, c]));
  const summaryOnly = ctx.visibility === 'summary';

  const makeCard = (row: RouteRowState) => {
    const cap = capByKey.get(row.key);
    const seat = row.approverSeatId ? seatById.get(row.approverSeatId) : undefined;
    const isVacant = row.requiresApproval && !seat?.personName;
    return {
      id: row.key,
      title: clampStencilText(cap?.what ?? row.key, 'rowTitle'),
      subtitle: summaryOnly
        ? row.requiresApproval
          ? isVacant
            ? 'Needs an approver seat'
            : 'Approver assigned'
          : 'No second signature needed'
        : clampStencilText(seatLabel(row, seatById), 'rowTitle'),
      amount: row.requiresApproval ? `${row.windowHours}h` : 'Direct',
      tag: clampStencilText(cap?.group ?? 'Work', 'chip'),
    };
  };

  const lanes: KanbanBoardModel['lanes'] =
    groupBy === 'status'
      ? [
          {
            id: 'vacant',
            title: 'Needs a person',
            totalLabel: `${needsPerson}`,
            active: needsPerson > 0,
            cards: rows
              .filter(
                (r) => r.requiresApproval && !seatById.get(r.approverSeatId ?? '')?.personName,
              )
              .map(makeCard),
          },
          {
            id: 'routed',
            title: 'Routed approver',
            totalLabel: `${rows.filter((r) => r.requiresApproval && Boolean(seatById.get(r.approverSeatId ?? '')?.personName)).length}`,
            cards: rows
              .filter(
                (r) =>
                  r.requiresApproval && Boolean(seatById.get(r.approverSeatId ?? '')?.personName),
              )
              .map(makeCard),
          },
          {
            id: 'direct',
            title: 'Owner signs',
            totalLabel: `${rows.filter((r) => !r.requiresApproval).length}`,
            cards: rows.filter((r) => !r.requiresApproval).map(makeCard),
          },
        ]
      : Array.from(new Set(ROUTED_CAPABILITIES.map((c) => c.group))).map((group) => {
          const groupRows = rows.filter((r) => capByKey.get(r.key)?.group === group);
          return {
            id: group.toLowerCase().replace(/\s+/g, '-'),
            title: group,
            totalLabel: `${groupRows.length}`,
            cards: groupRows.map(makeCard),
          };
        });

  const savedStamp = lastSavedAt(data.routing.routes);
  const headerActions: ExpandedAction[] = [
    ...(canEdit && !summaryOnly
      ? [
          {
            id: 'save_routing',
            label: saving ? 'Saving...' : 'Save routing',
            tone: 'primary' as const,
            disabled: !dirty || saving,
            confirm: {
              prompt: 'Save updated approval routes for this organization?',
              confirmLabel: 'Save routing',
            },
          },
        ]
      : []),
    { id: 'open_staff', label: 'Staff roles', tone: 'quiet' },
  ];

  return {
    headline: `${rows.length} routes`,
    statusPill: needsPerson > 0 ? `${needsPerson} vacant` : savedStamp ? 'Saved' : 'Defaults',
    error: saveError ?? undefined,
    lens: {
      chips: [
        { id: 'status', label: 'By status' },
        { id: 'group', label: 'By work area' },
      ],
      activeId: groupBy,
    },
    headerActions,
    lanes,
    handlers: {
      onSelectChip: (e) => {
        if (e.groupId === 'lens') setGroupBy(e.chipId as 'status' | 'group');
      },
      onSelectItem: handleSelectItem,
      onAction: handleAction,
    },
    zeroLine: ROUTING_EMPTY.message ?? 'No routing yet.',
  };
}
