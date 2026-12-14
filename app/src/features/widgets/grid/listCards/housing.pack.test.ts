import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '@lib/workspaceVisualIdentity';
import { isCaseRecordCard } from '../cardVisibility';
import { CARD_GROUPS, CARD_KEY_PATTERN } from '../gridTypes';
import rawHousingBlueprint from './blueprints/housing-placements.json';
import { getWorkspaceBlueprintById } from './blueprints';
import {
  centsToThousands,
  formatCentsCompactK,
  formatCentsUsd,
  mapHousingCardModel,
  mapPlacementsContractModel,
} from './models/housingModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { stripToStructure } from './stripToStructure';

const DASH_PATTERN = /[\u2013\u2014]/;

describe('housing-placements workspace blueprint pack', () => {
  const blueprint = parseBlueprint(rawHousingBlueprint);

  it('parses cleanly and is auto-discovered by the blueprints loader', () => {
    expect(blueprint.id).toBe('housing-placements');
    expect(blueprint.cards).toHaveLength(5);
    expect(getWorkspaceBlueprintById('housing-placements')).toEqual(blueprint);
    expect(WORKSPACE_ICON_OPTIONS.some((o) => o.id === blueprint.workspace.iconId)).toBe(true);
    expect(WORKSPACE_COLOR_OPTIONS.some((o) => o.id === blueprint.workspace.colorId)).toBe(true);
  });

  it('produces the exact seed order, grid sizes, groups, and non-case card keys', () => {
    const plan = packToPlan(blueprint);
    const seedSummary = plan.seeds.map((seed) =>
      typeof seed === 'string' ? seed : `${seed.key}:${seed.size.colSpan}x${seed.size.rowSpan}`,
    );
    expect(seedSummary).toEqual([
      'households-searching:2x2',
      'placements-vs-contract:2x1',
      'unit-inspections:2x1',
      'landlords-to-call:2x2',
      'grants-paying-for-placements:2x2',
    ]);

    for (const card of blueprint.cards) {
      expect(CARD_KEY_PATTERN.test(card.key)).toBe(true);
      expect(isCaseRecordCard({ key: card.key })).toBe(false);
      expect(CARD_GROUPS).toContain(card.group);
    }

    const grantsCard = blueprint.cards.find((c) => c.key === 'grants-paying-for-placements');
    expect(grantsCard?.group).toBe('grants');
    expect(grantsCard?.hasSummaryFace).toBe(false);

    const landlordsList = blueprint.lists.find((l) => l.key === 'landlords');
    const phoneField = landlordsList?.fields.find((f) => f.key === 'phone');
    const landlordsCard = blueprint.cards.find((c) => c.key === 'landlords-to-call');
    expect(phoneField?.lockLabel).toBe('Phone numbers: housing leads only');
    expect(landlordsCard?.lockPill).toBe(phoneField?.lockLabel);
  });

  it('satisfies all arithmetic invariants for open units, grants, and funnel stages', () => {
    const landlordsCard = blueprint.cards.find((c) => c.key === 'landlords-to-call')!;
    const unitCounts = (landlordsCard.rows ?? [])
      .filter((r) => r.kind === 'row' && Array.isArray(r.cells))
      .map((r) => Number(String((r.cells as unknown[])[2]).match(/(\d+)/)?.[1] ?? 0));
    expect(unitCounts).toEqual([4, 3, 2, 2]);
    expect(unitCounts.reduce((a, b) => a + b, 0)).toBe(11);

    const grantsCard = blueprint.cards.find((c) => c.key === 'grants-paying-for-placements')!;
    const grantCols = (grantsCard.rows ?? []).filter((r) => r.kind === 'column');
    const spentK = grantCols.map((c) => Number(c.spentK));
    const leftK = grantCols.map((c) => Number(c.leftK));
    const awardK = grantCols.map((c) => Number(c.awardK));
    expect(spentK).toEqual([268, 191, 62]);
    expect(leftK).toEqual([152, 89, 88]);
    const totalSpentK = spentK.reduce((a, b) => a + b, 0);
    const totalLeftK = leftK.reduce((a, b) => a + b, 0);
    const totalAwardK = awardK.reduce((a, b) => a + b, 0);
    expect(totalSpentK).toBe(521);
    expect(totalLeftK).toBe(329);
    expect(totalSpentK + totalLeftK).toBe(850);
    expect(totalAwardK).toBe(850);

    const funnelCard = blueprint.cards.find((c) => c.key === 'households-searching')!;
    const stages = (funnelCard.rows ?? []).filter((r) => r.kind === 'stage');
    const counts = stages.map((s) => Number(s.count));
    expect(counts).toEqual([62, 44, 31, 23, 9]);
    expect(counts[0]! - counts[1]!).toBe(18);
    expect(counts[1]! - counts[2]!).toBe(13);
    const funnelModel = mapHousingCardModel(funnelCard, blueprint, { mode: 'sample' });
    expect(funnelModel.headPill?.label).toBe('13 stuck on documents');
    expect(funnelModel.markModel.mark).toBe('funnel');
    if (funnelModel.markModel.mark === 'funnel') {
      expect(funnelModel.markModel.stages.map((s) => s.pct)).toEqual([100, 71, 50, 37, 15]);
    }
  });

  it('keeps money in cents and computes battery pace accurately', () => {
    expect(formatCentsUsd(52_100_000)).toBe('$521,000');
    expect(centsToThousands(26_800_000)).toBe(268);
    expect(formatCentsCompactK(26_800_000)).toBe('$268K');
    expect(formatCentsCompactK(26_800_000)).not.toContain('268000');

    const batteryCard = blueprint.cards.find((c) => c.key === 'placements-vs-contract')!;
    const onPace = mapPlacementsContractModel(batteryCard, {
      done: 38,
      target: 60,
      elapsedPct: 58,
    });
    expect(onPace.headPill).toEqual({ label: 'On pace', tone: 'ok' });
    if (onPace.markModel.mark === 'battery') {
      expect(onPace.markModel.months).toBeCloseTo(7.6, 5);
      expect(onPace.markModel.monthlyBurnLabel).toContain('22 households to go');
    }

    const behindPace = mapPlacementsContractModel(batteryCard, {
      done: 24,
      target: 60,
      elapsedPct: 58,
    });
    expect(behindPace.headPill).toEqual({ label: 'Behind pace', tone: 'warn' });
    if (behindPace.markModel.mark === 'battery') {
      expect(behindPace.markModel.monthlyBurnLabel).toContain('Behind pace:');
    }

    const clamped = mapPlacementsContractModel(batteryCard, {
      done: 120,
      target: 60,
      elapsedPct: 58,
    });
    if (clamped.markModel.mark === 'battery') {
      expect(clamped.markModel.months).toBe(12);
    }
  });

  it('returns honest needs-data models in production mode when live rows are absent', () => {
    for (const card of blueprint.cards) {
      const model = mapHousingCardModel(card, blueprint);
      expect(model.empty).toBe(true);
      expect(model.cannotShow).toBeDefined();
      expect(model.headlineValue).toBe("Phil can't show this yet");
    }
  });

  it('contains no em or en dashes anywhere in the blueprint or mapped outputs', () => {
    expect(DASH_PATTERN.test(JSON.stringify(rawHousingBlueprint))).toBe(false);
    for (const card of blueprint.cards) {
      const sampleModel = mapHousingCardModel(card, blueprint, { mode: 'sample' });
      const prodModel = mapHousingCardModel(card, blueprint, { mode: 'production' });
      expect(DASH_PATTERN.test(JSON.stringify(sampleModel))).toBe(false);
      expect(DASH_PATTERN.test(JSON.stringify(prodModel))).toBe(false);
    }
  });

  it('stripToStructure removes sample rows, values, and fictional names before sharing', () => {
    const stripped = stripToStructure(blueprint);
    expect(stripped.org).toBeUndefined();
    for (const list of stripped.lists) {
      expect(list.rowCount).toBeUndefined();
    }
    for (const card of stripped.cards) {
      expect(card.rows).toBeUndefined();
      expect(card.headline).toBeUndefined();
      expect(card.sub).toBeUndefined();
      expect(card.footnote).toBeUndefined();
      expect(card.pill).toBeUndefined();
      expect(card.legend).toBeUndefined();
      expect(card.axis).toBeUndefined();
    }
    const serialized = JSON.stringify(stripped);
    for (const sampleLeak of [
      'Bayside Housing Collective',
      'Alder Court Apartments',
      'Ruiz Property Management',
      'Lakeshore Gardens',
      'Fruitvale Flats',
      '$521,000',
      '23 searching now',
    ]) {
      expect(serialized).not.toContain(sampleLeak);
    }
  });
});
