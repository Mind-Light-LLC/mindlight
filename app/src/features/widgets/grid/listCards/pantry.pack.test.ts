import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '@lib/workspaceVisualIdentity';
import { cardVisibility } from '../cardVisibility';
import { CARD_KEY_PATTERN } from '../gridTypes';
import { getWorkspaceBlueprintById } from './blueprints';
import pantryRaw from './blueprints/pantry-food-distribution.json';
import {
  MAX_RUNWAY_ROWS_SHOWN,
  buildGoalPaceModel,
  buildPairedBarsModel,
  buildRunwayTableModel,
  buildSlotLanesModel,
  mapPantryCardModel,
} from './models/pantryModel';
import { parseBlueprint } from './parseBlueprint';
import { stripToStructure } from './stripToStructure';

describe('pantry-food-distribution blueprint pack', () => {
  it('parses via parseBlueprint and auto-registers in blueprints/index.ts', () => {
    const bp = parseBlueprint(pantryRaw);
    expect(bp.id).toBe('pantry-food-distribution');
    expect(bp.workspace.name).toBe('Food Distribution');
    expect(bp.workspace.iconId).toBe('pantry');
    expect(bp.workspace.colorId).toBe('emerald');
    expect(getWorkspaceBlueprintById('pantry-food-distribution')?.id).toBe(
      'pantry-food-distribution',
    );

    const validIcons = new Set(WORKSPACE_ICON_OPTIONS.map((o) => o.id));
    const validColors = new Set(WORKSPACE_COLOR_OPTIONS.map((o) => o.id));
    expect(validIcons.has(bp.workspace.iconId)).toBe(true);
    expect(validColors.has(bp.workspace.colorId)).toBe(true);
  });

  it('has five cards in board DOM order with exact sizes, valid keys, and full tier visibility', () => {
    const bp = parseBlueprint(pantryRaw);
    expect(bp.cards.map((c) => c.key)).toEqual([
      'households-this-week',
      'running-low',
      'saturday-volunteer-shifts',
      'pounds-vs-food-bank-target',
      'mobile-pantry-stops',
    ]);
    expect(bp.cards.map((c) => `${c.grid.cols}x${c.grid.rows}`)).toEqual([
      '2x2',
      '2x2',
      '2x2',
      '2x1',
      '2x1',
    ]);
    for (const card of bp.cards) {
      expect(CARD_KEY_PATTERN.test(card.key)).toBe(true);
      expect(card.group).toBe('programs');
      for (const tier of [0, 1, 2, 3, 4, 5, 6] as const) {
        expect(
          cardVisibility({ group: card.group, hasSummaryFace: card.hasSummaryFace }, { tier }),
        ).toBe('full');
      }
    }
  });

  it('satisfies all pantry arithmetic invariants including 64.5% pace', () => {
    const bp = parseBlueprint(pantryRaw);

    const barsCard = bp.cards[0]!;
    const barGroups = (barsCard.rows ?? []).filter((r) => r.kind === 'bar_group');
    const curSum = barGroups.reduce((s, r) => s + Number(r.value), 0);
    const priorSum = barGroups.reduce((s, r) => s + Number(r.ghost), 0);
    expect(curSum).toBe(533);
    expect(priorSum).toBe(489);
    expect(Math.round((100 * (curSum - priorSum)) / priorSum)).toBe(9);
    expect(Math.round((100 * 287) / curSum)).toBe(54);

    const shiftsCard = bp.cards[2]!;
    const lanes = (shiftsCard.rows ?? []).filter((r) => r.kind === 'lane');
    const filled = lanes.reduce((s, l) => s + Number(l.filled), 0);
    const capacity = lanes.reduce((s, l) => s + Number(l.capacity), 0);
    expect(filled).toBe(17);
    expect(capacity).toBe(22);
    expect(capacity - filled).toBe(5);

    const goal = buildGoalPaceModel({
      valueLb: 18400,
      targetLb: 25000,
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      asOf: '2026-12-20',
    });
    expect(goal.fillPct).toBe(73.6);
    expect(goal.paceAt).toBe(0.645);
    expect(goal.pacePct).toBe(64.5);
    expect(goal.paceTargetLb).toBe(16130);
    expect(goal.remainingLb).toBe(6600);
    expect(goal.statusLabel).toBe('Ahead of pace');
    expect(goal.statusTone).toBe('ok');

    const meterModel = mapPantryCardModel(bp.cards[3]!, bp);
    expect(meterModel?.markModel.mark).toBe('meters');
    if (meterModel?.markModel.mark === 'meters') {
      expect(meterModel.markModel.pace?.at).toBe(0.645);
    }
  });

  it('computes paired bars, runway table, and slot lanes from raw rows', () => {
    const visits = [
      ...Array.from({ length: 112 }, () => ({ visited_on: '2026-12-15' })),
      ...Array.from({ length: 134 }, () => ({ visited_on: '2026-12-17' })),
      ...Array.from({ length: 287 }, () => ({ visited_on: '2026-12-19' })),
      ...Array.from({ length: 104 }, () => ({ visited_on: '2026-12-08' })),
      ...Array.from({ length: 121 }, () => ({ visited_on: '2026-12-10' })),
      ...Array.from({ length: 264 }, () => ({ visited_on: '2026-12-12' })),
    ];
    const paired = buildPairedBarsModel(visits, '2026-12-20');
    expect(paired.currentTotal).toBe(533);
    expect(paired.priorTotal).toBe(489);
    expect(paired.percentChange).toBe(9);
    expect(paired.busiestSharePct).toBe(54);
    expect(paired.headline).toBe('533 households');

    const firstWeek = buildPairedBarsModel([{ visited_on: '2026-12-15' }], '2026-12-16');
    expect(firstWeek.percentChange).toBeNull();
    expect(firstWeek.sub).toContain('First week on record.');

    const runway = buildRunwayTableModel([
      {
        item: 'Diapers, size 4',
        short_name: 'diapers, size 4',
        on_hand: 14,
        unit: 'packs',
        daily_use: 2.8,
      },
      { item: 'Rice, 20 lb bags', short_name: 'rice', on_hand: 11, unit: 'bags', daily_use: 5 },
      {
        item: 'Canned beans',
        short_name: 'canned beans',
        on_hand: 380,
        unit: 'cans',
        daily_use: 120,
      },
      {
        item: 'Infant formula',
        short_name: 'infant formula',
        on_hand: 26,
        unit: 'cans',
        daily_use: 6,
      },
      {
        item: 'Cooking oil',
        short_name: 'cooking oil',
        on_hand: 20,
        unit: 'bottles',
        daily_use: 2,
      },
      {
        item: 'Peanut butter',
        short_name: 'peanut butter',
        on_hand: 22,
        unit: 'jars',
        daily_use: 2,
      },
      { item: 'Oatmeal', short_name: 'oatmeal', on_hand: 24, unit: 'boxes', daily_use: 2 },
    ]);
    expect(runway.underWeekCount).toBe(4);
    expect(runway.visibleRows).toHaveLength(MAX_RUNWAY_ROWS_SHOWN);
    expect(runway.visibleRows.map((r) => r.lastsDays)).toEqual([2, 3, 4, 5]);
    expect(runway.visibleRows[0]?.urgent).toBe(true);
    expect(runway.overflowCount).toBe(3);
    expect(runway.moreNote).toBe(
      'and 3 more under two weeks: cooking oil, peanut butter, oatmeal.',
    );

    const slots = [
      ...Array.from({ length: 4 }, () => ({
        role: 'Setup',
        starts_at: '7:00 AM',
        ends_at: '8:00 AM',
        filled: true,
      })),
      ...Array.from({ length: 3 }, () => ({
        role: 'Intake',
        starts_at: '8:00 AM',
        ends_at: '12:00 PM',
        filled: true,
      })),
      ...Array.from({ length: 2 }, () => ({
        role: 'Intake',
        starts_at: '8:00 AM',
        ends_at: '12:00 PM',
        filled: false,
      })),
      ...Array.from({ length: 9 }, () => ({
        role: 'Distribution',
        starts_at: '8:00 AM',
        ends_at: '12:00 PM',
        filled: true,
      })),
      { role: 'Distribution', starts_at: '8:00 AM', ends_at: '12:00 PM', filled: false },
      { role: 'Cleanup', starts_at: '12:00 PM', ends_at: '1:00 PM', filled: true },
      ...Array.from({ length: 2 }, () => ({
        role: 'Cleanup',
        starts_at: '12:00 PM',
        ends_at: '1:00 PM',
        filled: false,
      })),
    ];
    const gantt = buildSlotLanesModel(slots);
    expect(gantt.filledTotal).toBe(17);
    expect(gantt.capacityTotal).toBe(22);
    expect(gantt.openTotal).toBe(5);
    expect(gantt.axis).toEqual(['7 AM', '10 AM', '1 PM']);
    expect(gantt.lanes.map((l) => l.startPct)).toEqual([0, 16.67, 16.67, 83.33]);
    expect(gantt.lanes.map((l) => l.widthPct)).toEqual([16.67, 66.67, 66.67, 16.67]);
    expect(gantt.lanes.map((l) => l.sublabel)).toEqual([
      '7 to 8 AM, full',
      '8 AM to 12 PM, needs 2',
      '8 AM to 12 PM, needs 1',
      '12 to 1 PM, needs 2',
    ]);
    expect(gantt.lanes.map((l) => Boolean(l.warn))).toEqual([false, true, true, true]);
  });

  it('contains no em or en dashes anywhere in the blueprint JSON', () => {
    const serialized = JSON.stringify(pantryRaw);
    expect(serialized).not.toContain('\u2014');
    expect(serialized).not.toContain('\u2013');
  });

  it('strips fictional sample data via stripToStructure', () => {
    const bp = parseBlueprint(pantryRaw);
    const stripped = stripToStructure(bp);
    const serialized = JSON.stringify(stripped);
    const strippedCards = JSON.stringify(stripped.cards);
    expect(serialized).not.toContain('Valley Harvest Pantry');
    expect(strippedCards).not.toContain('533 households');
    expect(serialized).not.toContain('Rice, 20 lb bags');
    expect(serialized).not.toContain('18,400 lb');
    for (const card of stripped.cards) {
      expect(card.rows).toBeUndefined();
      expect(card.headline).toBeUndefined();
    }
    for (const list of stripped.lists) {
      expect(list.rowCount).toBeUndefined();
    }
  });
});
