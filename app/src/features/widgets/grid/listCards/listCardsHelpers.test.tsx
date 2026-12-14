import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultLayout, mergeLayout } from '../cardLayout';
import { createLocalCardLayoutStore } from '../cardLayoutStore';
import { cardRegistry } from '../cardModule';
import { cardSize } from '../cardSizes';
import type { WorkspaceBlueprint } from './blueprintTypes';
import {
  findWorkspaceBlueprint,
  getWorkspaceBlueprintById,
  getWorkspaceBlueprintPlaceholder,
  listWorkspaceBlueprints,
} from './blueprints';
import { createListCardModule } from './createListCardModule';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { renderBrief } from './renderBrief';
import { stripToStructure } from './stripToStructure';

const SAMPLE_PACK: WorkspaceBlueprint = parseBlueprint({
  id: 'sample-pack',
  org: { name: 'Sample Org', city: 'Oakland, CA', category: 'Housing' },
  workspace: {
    name: 'Sample Pack',
    subtitle: 'Track placements and follow ups.',
    intro: '**38 of 60 households** housed. **4 landlords** quiet for a month.',
    iconId: 'housing',
    colorId: 'cyan',
    phil_placeholder: 'Ask about placements or landlords',
  },
  lists: [
    {
      key: 'landlords',
      label: 'Landlords',
      importedFrom: 'Landlords.xlsx',
      rowCount: 214,
      fields: [
        {
          key: 'phone',
          label: 'Phone',
          kind: 'phone',
          sensitivity: 'leads_only',
          lockLabel: 'Phone numbers: housing leads only',
        },
      ],
    },
  ],
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 2 },
      face: 'funnel',
      source: { kind: 'existing', dataset: 'cases_caseload', listKey: null, label: 'From Cases' },
      headline: '23 searching now',
      sub: '62 referred',
      rows: [{ kind: 'stage', label: 'Referred', count: 62, pct: 100 }],
      pill: '13 stuck',
      axis: ['A', 'B'],
      legend: [{ label: 'Held', total: 10, series: 's1' }],
      footnote: 'Sample footnote',
      lockPill: 'Phone numbers: housing leads only',
      actions: ['Call'],
      outcome: 'card',
    },
    {
      key: 'placements-vs-contract',
      title: 'Placements vs contract',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 1 },
      face: 'battery',
      source: { kind: 'list', dataset: null, listKey: 'placements', label: 'From Placements' },
      outcome: 'card',
    },
    {
      key: 'unit-inspections',
      title: 'Unit inspections',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 1 },
      face: 'cantshow',
      source: { kind: 'none', dataset: null, listKey: null, label: 'Phil checked' },
      actions: ['Create a list', 'Not now'],
      outcome: 'needs_data',
    },
  ],
});

describe('stripToStructure', () => {
  it('drops sample fields while keeping structure and staying valid for parseBlueprint', () => {
    const stripped = stripToStructure(SAMPLE_PACK);
    expect(stripped.org).toBeUndefined();
    expect(stripped.lists[0]?.rowCount).toBeUndefined();
    expect(stripped.lists[0]?.fields[0]?.lockLabel).toBe('Phone numbers: housing leads only');

    const card = stripped.cards[0];
    expect(card?.rows).toBeUndefined();
    expect(card?.headline).toBeUndefined();
    expect(card?.sub).toBeUndefined();
    expect(card?.footnote).toBeUndefined();
    expect(card?.pill).toBeUndefined();
    expect(card?.legend).toBeUndefined();
    expect(card?.axis).toBeUndefined();
    expect(card?.lockPill).toBe('Phone numbers: housing leads only');
    expect(card?.actions).toEqual(['Call']);
    expect(() => parseBlueprint(stripped)).not.toThrow();
  });
});

describe('renderBrief', () => {
  it('renders **bold** spans as <b> elements and keeps surrounding text', () => {
    const { container } = render(
      <p>{renderBrief('**38 of 60 households** housed. **4 landlords** quiet.')}</p>,
    );
    const bolds = Array.from(container.querySelectorAll('b')).map((el) => el.textContent);
    expect(bolds).toEqual(['38 of 60 households', '4 landlords']);
    expect(container.textContent).toBe('38 of 60 households housed. 4 landlords quiet.');
  });

  it('returns plain text when there are no bold markers and null for empty string', () => {
    expect(renderBrief('Plain sentence only.')).toBe('Plain sentence only.');
    expect(renderBrief('')).toBeNull();
  });
});

describe('packToPlan and saved layout precedence', () => {
  it('maps blueprint cards to seeds in array order with recommended empty', () => {
    const plan = packToPlan(SAMPLE_PACK);
    expect(plan.recommended).toEqual([]);
    expect(plan.subtitle).toBe(SAMPLE_PACK.workspace.subtitle);
    expect(plan.briefSentence).toBe(SAMPLE_PACK.workspace.intro);
    expect(plan.seeds).toEqual([
      { key: 'households-searching', size: cardSize(2, 2) },
      { key: 'placements-vs-contract', size: cardSize(2, 1) },
      { key: 'unit-inspections', size: cardSize(2, 1) },
    ]);
  });

  it('seeds all pack rows once on a fresh store and lets a saved layout win after first save', async () => {
    const plan = packToPlan(SAMPLE_PACK);
    const modules = SAMPLE_PACK.cards.map((card) =>
      createListCardModule({ card, blueprint: SAMPLE_PACK }),
    );
    const registry = cardRegistry('programs', modules);
    const mem = new Map<string, string>();
    const store = createLocalCardLayoutStore(
      () =>
        ({
          getItem: (k: string) => mem.get(k) ?? null,
          setItem: (k: string, v: string) => {
            mem.set(k, v);
          },
        }) as unknown as Storage,
    );
    const scope = { orgKey: 'org-1:sample-pack', page: 'programs' as const };

    const freshSaved = await store.load(scope);
    expect(freshSaved).toEqual([]);
    const initial = defaultLayout(plan.seeds, registry.catalog);
    expect(initial.map((item) => item.key)).toEqual([
      'households-searching',
      'placements-vs-contract',
      'unit-inspections',
    ]);

    const rearranged = [
      { key: 'unit-inspections', order: 0, colSpan: 2, rowSpan: 1, removed: false },
      { key: 'households-searching', order: 1, colSpan: 2, rowSpan: 2, removed: false },
      { key: 'placements-vs-contract', order: 2, colSpan: 2, rowSpan: 1, removed: true },
    ];
    await store.save(scope, rearranged);

    const loaded = await store.load(scope);
    const merged = mergeLayout(initial, loaded, registry.catalog);
    expect(merged.filter((i) => !i.removed).map((i) => i.key)).toEqual([
      'unit-inspections',
      'households-searching',
    ]);
    expect(merged.find((i) => i.key === 'placements-vs-contract')?.removed).toBe(true);
  });
});

describe('blueprints loader helpers', () => {
  it('returns an array from listWorkspaceBlueprints and null for unknown ids', () => {
    expect(Array.isArray(listWorkspaceBlueprints())).toBe(true);
    expect(getWorkspaceBlueprintById('nonexistent-pack')).toBeNull();
    expect(findWorkspaceBlueprint({ id: 'nonexistent', name: 'Unknown' })).toBeNull();
    expect(getWorkspaceBlueprintPlaceholder({ id: 'nonexistent' })).toBeNull();
  });
});
