import { describe, expect, it } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import {
  ROUTED_CAPABILITIES,
  seatIdForMember,
} from '../../internal/components/routing/routingModel';
import { readOf } from '../data/teamPageData';
import { teamPageFixture } from '../data/teamPageFixture';
import {
  NOT_ROUTED,
  ROUTING_FAILED,
  SEAT_VACANT,
  routingFace,
  routingRosterModel,
  routingSeatsSummary,
} from './routingFace';

const page = teamPageFixture();
const ready = (face: ReturnType<typeof routingFace>) => {
  if (face.state !== 'ready') throw new Error(`expected ready, got ${face.state}`);
  return face;
};
const rowOf = (key: string) => {
  const row = ready(routingFace(page, 'large')).rows.find((entry) => entry.key === key);
  if (!row) throw new Error(`no row for ${key}`);
  return row;
};

describe('routingFace', () => {
  it('names the approver of each kind of work, with what happens on no answer', () => {
    expect(rowOf('finance.expense_approval')).toEqual({
      key: 'finance.expense_approval',
      group: 'Finance',
      what: 'Approve an expense',
      approver: { kind: 'named', name: 'Dana Kim', title: 'Finance manager', canDecide: true },
      ifNoAnswer: 'Any approver, 48 h',
    });
    // A seat can hold someone whose role is below the approver floor. The face shows it.
    expect(rowOf('grants.reporting').approver).toMatchObject({ canDecide: false });
  });

  it('says Seat vacant where nobody holds the seat, and nothing where no approval is needed', () => {
    expect(rowOf('volunteers.approvals')).toMatchObject({
      approver: { kind: 'vacant', label: SEAT_VACANT },
      ifNoAnswer: NOT_ROUTED,
    });
    expect(rowOf('donors.outreach')).toMatchObject({
      approver: { kind: 'not_required' },
      ifNoAnswer: null,
    });
  });

  it('says how many kinds of work a preview hides, and hides a vacant seat last', () => {
    const face = ready(routingFace(page, 'large'));
    expect(face.shown).toEqual({ value: 6, of: 9, unit: 'kinds of work shown' });
    expect(face.hiddenCount).toBe(3);
    // The vacant seat is seventh in the tab's order and still on a face of six, in that order.
    expect(face.rows.map((row) => row.key)).toEqual([
      'finance.expense_approval',
      'finance.reporting',
      'grants.submission',
      'grants.reporting',
      'donors.outreach',
      'volunteers.approvals',
    ]);
    expect(ready(routingFace(page, 'wide')).hiddenCount).toBe(6);
    const small = ready(routingFace(page, '1x1'));
    expect(small).toMatchObject({ rows: [], hiddenCount: ROUTED_CAPABILITIES.length });
    expect(small.vacant.value).toBe(1);
  });

  it('counts vacant seats against the kinds of work that need an approver', () => {
    const face = ready(routingFace(page, 'large'));
    expect(face.vacant).toEqual({ value: 1, of: 7, unit: 'seat vacant' });
    expect(face.savedAt).toBe('2026-11-10T17:00:00Z');
  });

  it('shows every default as vacant when routing was never saved', () => {
    const routing = { positions: [], assignments: [], routes: [] };
    const face = ready(routingFace({ ...page, routing }, 'tall'));
    expect(face.vacant).toEqual({ value: 7, of: 7, unit: 'seats vacant' });
    expect(face.savedAt).toBeNull();
    expect(face.rows.every((row) => row.approver.kind === 'vacant')).toBe(true);
  });

  it('is loading or failed with the read, never a table of vacant seats', () => {
    const reads = (routing: ReturnType<typeof readOf>) => ({ ...page.reads, routing });
    const loading = routingFace({ ...page, reads: reads(readOf(true, null)) }, 'large');
    expect(loading.state).toBe('loading');
    const failed = { state: 'failed', sentence: ROUTING_FAILED };
    expect(routingFace({ ...page, reads: reads(readOf(false, 'x')) }, 'large')).toEqual(failed);
    expect(routingFace({ ...page, routing: null }, 'large')).toEqual(failed);
  });
});

describe('routingRosterModel', () => {
  const fullView: StencilView = { size: cardSize(2, 2), sizeClass: 'large', visibility: 'full' };

  it('keeps total non-zero, conveys vacant denominator in unit, and sorts vacant and below-floor first', () => {
    const model = routingRosterModel(page, fullView);
    expect(model.total).toBe(9);
    expect(model.unit).toBe('routed, 1 of 7 seat vacant');
    expect(model.members[0]).toMatchObject({
      id: 'volunteers.approvals',
      status: { label: SEAT_VACANT, tone: 'warn' },
      kind: 'organization',
    });
    expect(model.members[1]).toMatchObject({
      id: 'grants.reporting',
      detail: 'Leo Park · Program director',
      status: { label: 'Below floor', tone: 'warn' },
    });
    expect(model.byStatus).toEqual([
      { label: SEAT_VACANT, tone: 'warn', count: 1 },
      { label: 'Below floor', tone: 'warn', count: 1 },
      { label: 'Can approve', tone: 'ok', count: 5 },
      { label: 'Owner signs', tone: 'quiet', count: 2 },
    ]);
  });

  it('says all seats filled when zero are vacant and withholds names at summary', () => {
    const filledRoutes = (page.routing?.routes ?? []).map((route) =>
      route.capability_key === 'volunteers.approvals'
        ? { ...route, approver_position_id: seatIdForMember(page.nonprofitId, 'team-maya') }
        : route,
    );
    const filledPage = {
      ...page,
      routing: { ...page.routing!, routes: filledRoutes },
    };
    const model = routingRosterModel(filledPage, { ...fullView, visibility: 'summary' });
    expect(model.total).toBe(9);
    expect(model.unit).toBe('routed, all 7 seats filled');
    expect(model.members).toEqual([]);
  });

  it('handles zero and single approval-seat edge cases cleanly in roster and brief summary', () => {
    const mayaSeat = seatIdForMember(page.nonprofitId, 'team-maya');
    const noApprovalRoutes = ROUTED_CAPABILITIES.map(({ key }) => ({
      capability_key: key,
      requires_approval: false,
      approver_position_id: null,
    }));
    const zeroApproval = routingRosterModel(
      { ...page, routing: { ...page.routing!, routes: noApprovalRoutes } },
      fullView,
    );
    expect(zeroApproval.unit).toBe('routed, no approval seats required');
    expect(routingSeatsSummary({ value: 0, of: 0, unit: 'seats vacant' })).toBe(
      'no approval seats required',
    );

    const oneApprovalRoutes = ROUTED_CAPABILITIES.map(({ key }, idx) => ({
      capability_key: key,
      requires_approval: idx === 0,
      approver_position_id: idx === 0 ? mayaSeat : null,
    }));
    const oneApproval = routingRosterModel(
      { ...page, routing: { ...page.routing!, routes: oneApprovalRoutes } },
      fullView,
    );
    expect(oneApproval.unit).toBe('routed, 1 approval seat filled');
    expect(routingSeatsSummary({ value: 0, of: 1, unit: 'seats vacant' })).toBe(
      '1 approval seat filled',
    );
    expect(routingSeatsSummary({ value: 0, of: 7, unit: 'seats vacant' })).toBe(
      'all 7 approval seats filled',
    );
  });
});
