import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSlot } from '../CardFrame';
import { CardFace } from '../stencils/StencilFace';
import type { WorkspaceBlueprint } from './blueprintTypes';
import { blueprintCardToSampleModel, createListCardModule } from './createListCardModule';
import { parseBlueprint } from './parseBlueprint';
import { useWorkspacePackPlan } from './useWorkspacePackPlan';

const TEST_BLUEPRINT: WorkspaceBlueprint = parseBlueprint({
  id: 'housing-test',
  workspace: {
    name: 'Housing Placements',
    subtitle: 'Referral to signed lease.',
    intro: '**38 of 60** housed.',
    iconId: 'housing',
    colorId: 'cyan',
    phil_placeholder: 'Ask about placements',
  },
  lists: [
    {
      key: 'landlords',
      label: 'Landlords',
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
      source: {
        kind: 'existing',
        dataset: 'cases_caseload',
        listKey: null,
        label: 'From Case Management, 62 households',
      },
      headline: '23 searching now',
      rows: [
        { kind: 'icon', name: 'Users' },
        { kind: 'subline', text: '62 referred, not yet housed.' },
        { kind: 'pill', tone: 'warn', text: '13 stuck on documents' },
        { kind: 'stage', label: 'Referred', count: 62, pct: 100, valueLabel: '62 · 100%' },
      ],
      outcome: 'card',
    },
    {
      key: 'landlords-to-call',
      title: 'Landlords to call',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 2 },
      face: 'table',
      source: {
        kind: 'list',
        dataset: null,
        listKey: 'landlords',
        label: 'From your Landlords list, 214 rows',
      },
      headline: '4 quiet for a month',
      rows: [
        { kind: 'columns', labels: ['Landlord', 'Quiet for'] },
        {
          kind: 'row',
          cells: ['Alder Court', '41 days'],
          emphasis: [1],
          action: 'Call',
          ariaLabel: 'Call Alder Court',
        },
      ],
      lockPill: 'Phone numbers: housing leads only',
      actions: ['Call'],
      outcome: 'card',
    },
    {
      key: 'unit-inspections',
      title: 'Unit inspections',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 1 },
      face: 'cantshow',
      source: {
        kind: 'none',
        dataset: null,
        listKey: null,
        label: 'Phil checked Case Management',
      },
      headline: "Phil can't show this yet",
      rows: [{ kind: 'description', text: 'Want a list for unit inspections?' }],
      actions: ['Create a list', 'Not now'],
      outcome: 'needs_data',
    },
  ],
});

const SLOT: CardSlot = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
  open: () => undefined,
};

describe('createListCardModule', () => {
  it('keeps page programs, lg popup with source, and honest cannotShow default when model is omitted', () => {
    const onAction = vi.fn();
    const card = TEST_BLUEPRINT.cards[2]!;
    const mod = createListCardModule({ card, blueprint: TEST_BLUEPRINT, onAction });

    expect(mod.card.page).toBe('programs');
    expect(mod.card.key).toBe('unit-inspections');
    expect(mod.popup).toEqual({ size: 'lg', source: 'Phil checked Case Management' });

    const state = mod.useCardState();
    expect(state.status).toBe('empty');
    if (state.status === 'empty') {
      expect(state.title).toBe("Phil can't show this yet");
      expect(state.action.label).toBe('Create a list');
      expect(state.secondaryAction?.label).toBe('Not now');
      state.action.onClick();
      state.secondaryAction?.onClick();
    }
    expect(onAction).toHaveBeenCalledWith('primary:unit-inspections');
    expect(onAction).toHaveBeenCalledWith('secondary:unit-inspections');
  });

  it('renders sample rows through the V8ViewCard model seam and fires row actions', () => {
    const onAction = vi.fn();
    const tableCard = TEST_BLUEPRINT.cards[1]!;
    const mod = createListCardModule({
      card: tableCard,
      blueprint: TEST_BLUEPRINT,
      model: blueprintCardToSampleModel(tableCard),
      onAction,
    });
    expect(mod.useCardState().status).toBe('ready');

    render(<CardFace module={mod} slot={SLOT} />);
    expect(screen.getByText('4 quiet for a month')).toBeInTheDocument();
    expect(screen.getByText('Phone numbers: housing leads only')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Call Alder Court' }));
    expect(onAction).toHaveBeenCalledWith('landlords-to-call:0', 'landlords-to-call-0');
  });
});

describe('useWorkspacePackPlan', () => {
  it('returns plan, modules, and placeholder and strips sample data when no modelForCard is given', () => {
    const { result } = renderHook(() =>
      useWorkspacePackPlan(
        { id: 'housing-test', label: 'Housing Placements' },
        {
          blueprint: TEST_BLUEPRINT,
        },
      ),
    );
    expect(result.current.plan?.seeds).toHaveLength(3);
    expect(result.current.modules).toHaveLength(3);
    expect(result.current.placeholder).toBe('Ask about placements');
    expect(result.current.blueprint?.cards[0]?.rows).toBeUndefined();
    expect(result.current.modules[0]?.useCardState().status).toBe('empty');
  });

  it('returns null plan and empty modules when no blueprint matches', () => {
    const { result } = renderHook(() =>
      useWorkspacePackPlan({ id: 'unknown-ws', label: 'Unknown' }),
    );
    expect(result.current.plan).toBeNull();
    expect(result.current.modules).toEqual([]);
    expect(result.current.placeholder).toBeNull();
  });
});
