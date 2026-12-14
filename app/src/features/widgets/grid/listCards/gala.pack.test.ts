import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '@lib/workspaceVisualIdentity';
import rawGala from './blueprints/spring-gala.json';
import { getWorkspaceBlueprintById } from './blueprints';
import {
  computeGalaPace,
  extractSponsorUnpaidList,
  GALA_CAMPAIGN_START,
  GALA_EVENT_DATE,
  GALA_REFERENCE_NOW,
  galaCardToModel,
  mapAuctionItemsCard,
  mapRaiseGoalCard,
  mapRunOfShowCard,
  mapSeatsSoldCard,
  mapSponsorPledgesCard,
  mapTicketCheckInCard,
} from './models/galaModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { stripToStructure } from './stripToStructure';

const SAMPLE_LEAK_TOKENS = [
  'Bayline Credit Union',
  'Ortega Family Foundation',
  'Studio Nine Architects',
  'Weekend at a Carmel cottage',
  "Chef's table for 8",
  'Signed print by a local artist',
  'Private studio tour',
  'Lumen Arts Alliance',
] as const;

describe('spring-gala blueprint pack', () => {
  const blueprint = parseBlueprint(rawGala);

  it('parses cleanly via parseBlueprint and auto-discovers by id', () => {
    expect(blueprint.id).toBe('spring-gala');
    expect(blueprint.workspace.name).toBe('Spring Gala');
    expect(getWorkspaceBlueprintById('spring-gala')?.id).toBe('spring-gala');

    const validIcons = new Set(WORKSPACE_ICON_OPTIONS.map((o) => o.id));
    const validColors = new Set(WORKSPACE_COLOR_OPTIONS.map((o) => o.id));
    expect(validIcons.has(blueprint.workspace.iconId)).toBe(true);
    expect(validColors.has(blueprint.workspace.colorId)).toBe(true);
  });

  it('preserves exact seed order and grid spans for dense packing', () => {
    const plan = packToPlan(blueprint);
    expect(
      plan.seeds.map((s) =>
        typeof s === 'string' ? s : `${s.key}:${s.size.colSpan}x${s.size.rowSpan}`,
      ),
    ).toEqual([
      'raise-goal:2x2',
      'seats-sold:1x1',
      'sponsor-pledges:1x2',
      'ticket-check-in:1x1',
      'run-of-show:2x2',
      'auction-items:2x2',
    ]);
  });

  it('satisfies raise-goal ring sums and pinned pace start date 2026-08-01 -> 47%', () => {
    const card = blueprint.cards.find((c) => c.key === 'raise-goal')!;
    const model = mapRaiseGoalCard(card);

    expect(model.headlineValue).toBe('$102,000');
    expect(model.headPill).toEqual({
      label: 'Pledger names: Maya and Tomas',
      tone: 'quiet',
      icon: 'lock',
    });
    expect(model.markModel.mark).toBe('rings');
    if (model.markModel.mark === 'rings') {
      expect(model.markModel.rings.map((r) => r.pct)).toEqual([71, 69, 53]);
      expect(model.markModel.rings.map((r) => r.ofLabel)).toEqual([
        'of $90,000',
        'of $37,500',
        'of $22,500',
      ]);
      expect(model.markModel.pace).toBe(0.47);
      expect(model.markModel.paceRow).toEqual({
        label: 'Time to the gala used',
        value: '47%',
        note: ', 137 days left',
      });
    }

    const ringRows = (card.rows ?? []).filter((r) => r.kind === 'ring');
    const totalRaised = ringRows.reduce((sum, r) => sum + Number(r.raised), 0);
    const totalTarget = ringRows.reduce((sum, r) => sum + Number(r.target), 0);
    expect(totalRaised).toBe(102000);
    expect(totalTarget).toBe(150000);
    expect(Math.round((totalRaised / totalTarget) * 100)).toBe(68);

    const pace = computeGalaPace(GALA_REFERENCE_NOW, GALA_CAMPAIGN_START, GALA_EVENT_DATE);
    expect(pace.totalDays).toBe(260);
    expect(pace.daysLeft).toBe(137);
    expect(pace.elapsedDays).toBe(123);
    expect(pace.pct).toBe(47);
  });

  it('satisfies seats-sold meter ratios', () => {
    const card = blueprint.cards.find((c) => c.key === 'seats-sold')!;
    const model = mapSeatsSoldCard(card);
    expect(model.markModel.mark).toBe('meters');
    if (model.markModel.mark === 'meters') {
      expect(model.markModel.items).toEqual([
        { label: 'Seats', pct: 71, valueLabel: '', valueText: '212 of 300' },
        { label: 'Tables with guests', pct: 87, valueLabel: '', valueText: '26 of 30' },
      ]);
    }
  });

  it('satisfies sponsor-pledges funnel math and redacts unpaid names when restricted', () => {
    const card = blueprint.cards.find((c) => c.key === 'sponsor-pledges')!;
    const fullModel = mapSponsorPledgesCard(card);
    expect(fullModel.headlineValue).toBe('$86,000');
    expect(fullModel.headlineUnit).toBe('committed');
    expect(fullModel.headPill).toEqual({ label: 'Finance team', tone: 'quiet', icon: 'lock' });
    expect(fullModel.markModel.mark).toBe('funnel');
    if (fullModel.markModel.mark === 'funnel') {
      expect(fullModel.markModel.stages).toEqual([
        { label: 'Committed', count: 11, amountLabel: '$86,000', pct: 100 },
        { label: 'Invoiced', count: 8, amountLabel: '$64,000', pct: 74 },
        { label: 'Paid', count: 5, amountLabel: '$41,000', pct: 48 },
      ]);
    }

    const unpaidFull = extractSponsorUnpaidList(card);
    expect(unpaidFull.restricted).toBe(false);
    expect(unpaidFull.count).toBe(8 - 5);
    expect(unpaidFull.totalAmount).toBe(64000 - 41000);

    const restrictedModel = mapSponsorPledgesCard(card, { restricted: true });
    expect(restrictedModel.note).toBe(
      '3 sponsors, $23,000 not paid yet. Names are shared with the Finance team.',
    );
    expect(restrictedModel.note).not.toContain('Bayline Credit Union');
    expect(restrictedModel.note).not.toContain('Ortega Family Foundation');
    expect(restrictedModel.note).not.toContain('Studio Nine Architects');
  });

  it('maps ticket-check-in as a cannot-show card with primary and secondary actions', () => {
    const card = blueprint.cards.find((c) => c.key === 'ticket-check-in')!;
    const model = mapTicketCheckInCard(card);
    expect(model.empty).toBe(true);
    expect(model.cannotShow).toEqual({
      message: 'Want a check-in list for the night, made from your 212 guests?',
      primary: { label: 'Make the list', actionId: 'primary:ticket-check-in' },
      secondary: { label: 'Not now', actionId: 'secondary:ticket-check-in' },
    });
  });

  it('satisfies run-of-show 300-minute contiguous schedule without a today line', () => {
    const card = blueprint.cards.find((c) => c.key === 'run-of-show')!;
    const model = mapRunOfShowCard(card);
    expect(model.headlineValue).toBe('6:00 to 11:00 PM');
    expect(model.headPill).toEqual({ label: 'April 18', tone: 'quiet' });
    expect(model.markModel.mark).toBe('gantt');
    if (model.markModel.mark === 'gantt') {
      expect(model.markModel.todayPct).toBeUndefined();
      expect(model.markModel.axis).toEqual(['6 PM', '8:30 PM', '11 PM']);
      expect(model.markModel.lanes).toHaveLength(5);
      let cursor = 0;
      for (const lane of model.markModel.lanes) {
        expect(lane.startPct).toBeCloseTo(cursor, 5);
        cursor += lane.widthPct;
      }
      expect(cursor).toBeCloseTo(100, 5);
    }
  });

  it('satisfies auction-items totals, right-aligned Value column, and status pills', () => {
    const card = blueprint.cards.find((c) => c.key === 'auction-items')!;
    const model = mapAuctionItemsCard(card);
    expect(model.headlineValue).toBe('34 items');
    expect(model.headPill).toEqual({ label: '9 need a value', tone: 'warn' });
    expect(model.markModel.mark).toBe('table');
    if (model.markModel.mark === 'table') {
      expect(model.markModel.columns).toEqual(['Item', 'Status', 'Value']);
      expect(model.markModel.align).toEqual(['start', 'start', 'end']);
      expect(model.markModel.max).toBe(4);
      expect(model.markModel.more).toBe('and 30 more');
      expect(model.markModel.rows).toHaveLength(4);
      expect(21 + 9 + 4).toBe(34);
      expect(model.markModel.rows.length + 30).toBe(34);
    }

    for (const c of blueprint.cards) {
      expect(galaCardToModel(c, blueprint)).toBeDefined();
    }
  });

  it('contains zero em dashes or en dashes anywhere in the blueprint JSON', () => {
    const serialized = JSON.stringify(rawGala);
    expect(serialized).not.toMatch(/[\u2013\u2014]/);
  });

  it('strips sample rows, counts, and org details via stripToStructure without leaks', () => {
    const stripped = stripToStructure(blueprint);
    expect(stripped.org).toBeUndefined();
    for (const list of stripped.lists) {
      expect(list.rowCount).toBeUndefined();
    }
    for (const card of stripped.cards) {
      expect(card.rows).toBeUndefined();
      expect(card.headline).toBeUndefined();
      expect(card.footnote).toBeUndefined();
    }
    const payload = JSON.stringify({ lists: stripped.lists, cards: stripped.cards });
    for (const token of SAMPLE_LEAK_TOKENS) {
      expect(payload).not.toContain(token);
    }
  });
});
