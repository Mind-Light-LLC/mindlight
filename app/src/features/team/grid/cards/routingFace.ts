/**
 * Routing (`routing`): each routed kind of work with the person who approves it or "Seat
 * vacant", and how many seats are vacant. Rows and seats come from `routingModel.ts`. A face
 * that shows fewer than every kind of work says how many it hides, and hides a vacant seat
 * last. It decides nothing: who may approve is the server's rule. Pure.
 */
import type { RosterModel, StencilStatus, StencilView } from '@features/widgets';
import {
  ROUTED_CAPABILITIES,
  lastSavedAt,
  rowsFromRoutes,
  seatsForTable,
  type RouteRowState,
  type Seat,
} from '../../internal/components/routing/routingModel';
import type { TeamPageData } from '../data/teamPageData';
import { plural, readNotReady, type FaceCount, type FaceModel, type FaceSize } from './faceModel';

export const SEAT_VACANT = 'Seat vacant';
export const NOT_ROUTED = 'Not routed';
export const ROUTING_FAILED = 'Could not load routing.';

export type RoutingApprover =
  | { kind: 'named'; name: string; title: string; canDecide: boolean }
  /** Approval is needed and nobody holds the seat, or no seat is named. */
  | { kind: 'vacant'; label: typeof SEAT_VACANT }
  /** The owner does this work without a second signature. */
  | { kind: 'not_required' };

export interface RoutingFaceRow {
  key: string;
  group: string;
  what: string;
  approver: RoutingApprover;
  /** What happens when the approver does not answer. Null when nobody has to approve. */
  ifNoAnswer: string | null;
}

export interface RoutingReady {
  /** In the Routing tab's own order. */
  rows: RoutingFaceRow[];
  /** Kinds of work on the face, of every kind the organization routes. */
  shown: FaceCount;
  /** Kinds of work the face does not show. The card opens the full table. */
  hiddenCount: number;
  /** Kinds of work with nobody to approve them, of those that need an approver. */
  vacant: FaceCount;
  /** When routing was last saved. Null when it never was: every row is then a default. */
  savedAt: string | null;
}

export type RoutingFace = FaceModel<RoutingReady>;

export type RoutingFaceInput = Pick<TeamPageData, 'routing' | 'team' | 'nonprofitId' | 'reads'>;

/** How many kinds of work each size shows. 1x1 shows the vacant count alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 3, tall: 6, large: 6 };

function approverOf(row: RouteRowState, seats: ReadonlyMap<string, Seat>): RoutingApprover {
  if (!row.requiresApproval) return { kind: 'not_required' };
  const seat = row.approverSeatId ? seats.get(row.approverSeatId) : undefined;
  if (!seat?.personName) return { kind: 'vacant', label: SEAT_VACANT };
  return { kind: 'named', name: seat.personName, title: seat.title, canDecide: seat.canDecide };
}

function ifNoAnswer(approver: RoutingApprover, windowHours: number): string | null {
  if (approver.kind === 'not_required') return null;
  return approver.kind === 'vacant' ? NOT_ROUTED : `Any approver, ${windowHours} h`;
}

/** Computes every routed capability row in the Routing tab's order. */
export function allRoutingRows(input: RoutingFaceInput): RoutingFaceRow[] | null {
  if (readNotReady(input.reads.routing, ROUTING_FAILED) || !input.routing) return null;
  const { positions, assignments, routes } = input.routing;
  const table = seatsForTable(input.nonprofitId, input.team, { positions, assignments });
  const seats = new Map(table.map((seat) => [seat.id, seat]));
  const states = new Map(rowsFromRoutes(routes).map((row) => [row.key, row]));
  return ROUTED_CAPABILITIES.flatMap(({ key, group, what }): RoutingFaceRow[] => {
    const state = states.get(key);
    if (!state) return [];
    const approver = approverOf(state, seats);
    return [{ key, group, what, approver, ifNoAnswer: ifNoAnswer(approver, state.windowHours) }];
  });
}

/** The Routing face: who approves each kind of work, and which seats nobody holds. */
export function routingFace(input: RoutingFaceInput, size: FaceSize): RoutingFace {
  const notReady = readNotReady(input.reads.routing, ROUTING_FAILED);
  if (notReady) return notReady;
  if (!input.routing) return { state: 'failed', sentence: ROUTING_FAILED };

  const all = allRoutingRows(input) ?? [];
  const isVacant = (row: RoutingFaceRow) => row.approver.kind === 'vacant';
  const kept = new Set(
    [...all.filter(isVacant), ...all.filter((row) => !isVacant(row))]
      .slice(0, ROWS[size])
      .map((row) => row.key),
  );
  const rows = all.filter((row) => kept.has(row.key));
  const vacantCount = all.filter(isVacant).length;
  return {
    state: 'ready',
    rows,
    shown: { value: rows.length, of: all.length, unit: 'kinds of work shown' },
    hiddenCount: all.length - rows.length,
    vacant: {
      value: vacantCount,
      of: all.filter((row) => row.approver.kind !== 'not_required').length,
      unit: plural(vacantCount, 'seat vacant', 'seats vacant'),
    },
    savedAt: lastSavedAt(input.routing.routes),
  };
}

function routePriority(row: RoutingFaceRow): number {
  if (row.approver.kind === 'vacant') return 0;
  if (row.approver.kind === 'named' && !row.approver.canDecide) return 1;
  if (row.approver.kind === 'named') return 2;
  return 3;
}

function routeStatus(row: RoutingFaceRow): StencilStatus {
  if (row.approver.kind === 'vacant') return { label: SEAT_VACANT, tone: 'warn' };
  if (row.approver.kind === 'not_required') return { label: 'Owner signs', tone: 'quiet' };
  return row.approver.canDecide
    ? { label: 'Can approve', tone: 'ok' }
    : { label: 'Below floor', tone: 'warn' };
}

function routeDetail(row: RoutingFaceRow): string {
  if (row.approver.kind === 'vacant') return `${row.group} · ${NOT_ROUTED}`;
  if (row.approver.kind === 'not_required') return 'No second signature needed';
  return `${row.approver.name} · ${row.approver.title}`;
}

/** Plain-language summary of approval-seat vacancy for `TeamPhilBrief`. */
export function routingSeatsSummary(vacant: FaceCount): string {
  if (vacant.value > 0) return `${vacant.value} of ${vacant.of} ${vacant.unit}`;
  if (vacant.of === 0) return 'no approval seats required';
  if (vacant.of === 1) return '1 approval seat filled';
  return `all ${vacant.of} approval seats filled`;
}

/** Stencil model for `routing` (`roster`). Sorts vacant and below-floor routes first. */
export function routingRosterModel(input: RoutingFaceInput, view: StencilView): RosterModel {
  const all = allRoutingRows(input);
  if (!all) {
    const notReady = readNotReady(input.reads.routing, ROUTING_FAILED);
    return {
      total: 0,
      unit: 'kinds of work',
      members: [],
      byStatus: [],
      zeroLine: notReady?.state === 'failed' ? ROUTING_FAILED : 'No routing configured yet.',
      action: { label: 'Open routing' },
    };
  }
  const vacantCount = all.filter((row) => row.approver.kind === 'vacant').length;
  const approverCount = all.filter((row) => row.approver.kind !== 'not_required').length;
  const unit =
    vacantCount > 0
      ? `routed, ${vacantCount} of ${approverCount} ${plural(vacantCount, 'seat vacant', 'seats vacant')}`
      : approverCount === 0
        ? 'routed, no approval seats required'
        : approverCount === 1
          ? 'routed, 1 approval seat filled'
          : `routed, all ${approverCount} seats filled`;
  const belowFloorCount = all.filter(
    (row) => row.approver.kind === 'named' && !row.approver.canDecide,
  ).length;
  const canApproveCount = all.filter(
    (row) => row.approver.kind === 'named' && row.approver.canDecide,
  ).length;
  const ownerSignsCount = all.filter((row) => row.approver.kind === 'not_required').length;

  const byStatus: (StencilStatus & { count: number })[] = [];
  if (vacantCount > 0) byStatus.push({ label: SEAT_VACANT, tone: 'warn', count: vacantCount });
  if (belowFloorCount > 0) {
    byStatus.push({ label: 'Below floor', tone: 'warn', count: belowFloorCount });
  }
  if (canApproveCount > 0) {
    byStatus.push({ label: 'Can approve', tone: 'ok', count: canApproveCount });
  }
  if (ownerSignsCount > 0) {
    byStatus.push({ label: 'Owner signs', tone: 'quiet', count: ownerSignsCount });
  }

  const members =
    view.visibility === 'summary'
      ? []
      : [...all]
          .sort((a, b) => routePriority(a) - routePriority(b))
          .map((row) => ({
            id: row.key,
            title: row.what,
            detail: routeDetail(row),
            status: routeStatus(row),
            kind: 'organization' as const,
          }));

  return {
    total: all.length,
    unit,
    members,
    byStatus,
    zeroLine: 'No routing configured yet.',
    action: { label: 'Open routing' },
  };
}
