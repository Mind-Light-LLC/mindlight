/**
 * Adapts any `StakeholderCardDefinition` + `StakeholderCardResolvedData` onto one
 * of the ten canonical card stencils (`UI-WID-07`, `DR-013`) so every stakeholder
 * workspace (Charities, Board, Foundations, Corporate, Donors, Beneficiaries)
 * shares one card kit while keeping per-workspace colors, responsive sizing,
 * and `summary` visibility redaction.
 */
import {
  type CardSizeSpan,
  type StakeholderCardDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import type { CardSlot } from '../grid/CardFrame';
import type { CardPage, CardSize, CardSizeClass } from '../grid/gridTypes';
import type { CardStencil, StencilView } from '../grid/stencils';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { adaptLegacyChartPlot, chartTestIdForPlot } from './stakeholderChartAdapter';
import {
  adaptStencilPayload,
  type AdaptedStakeholderStencil,
  type StakeholderStencilHandlers,
} from './stakeholderStencilPayloads';

export type { AdaptedStakeholderStencil, StakeholderStencilHandlers };

export interface StencilSlotOptions {
  readonly kind?: WorkspaceStakeholderKind;
  readonly visibility?: 'full' | 'summary';
}

const SPAN_TO_VIEW: Readonly<Record<CardSizeSpan, { size: CardSize; sizeClass: CardSizeClass }>> = {
  '1x1': { size: { colSpan: 1, rowSpan: 1 }, sizeClass: '1x1' },
  '2x1': { size: { colSpan: 2, rowSpan: 1 }, sizeClass: 'wide' },
  '2x2': { size: { colSpan: 2, rowSpan: 2 }, sizeClass: 'large' },
  '4x1': { size: { colSpan: 4, rowSpan: 1 }, sizeClass: 'wide' },
};

const ALL_PRESET_SIZES: readonly CardSize[] = [
  SPAN_TO_VIEW['1x1'].size,
  SPAN_TO_VIEW['2x1'].size,
  SPAN_TO_VIEW['2x2'].size,
  SPAN_TO_VIEW['4x1'].size,
];

export const PAGE_BY_DISCIPLINE: Readonly<Record<WorkspaceStakeholderKind, CardPage>> = {
  nonprofit: 'home',
  board: 'auditing',
  foundation: 'grants',
  corporate: 'events',
  donor: 'donors',
  beneficiary: 'programs',
};

export function stencilViewForSpan(
  span: CardSizeSpan,
  visibility: 'full' | 'summary' = 'full',
): StencilView {
  const mapped = SPAN_TO_VIEW[span] ?? SPAN_TO_VIEW['2x1'];
  return { size: mapped.size, sizeClass: mapped.sizeClass, visibility };
}

export function stencilSlotForStakeholderCard(
  card: StakeholderCardDefinition,
  span: CardSizeSpan,
  arranging: boolean,
  options?: StencilSlotOptions,
): CardSlot {
  const mapped = SPAN_TO_VIEW[span] ?? SPAN_TO_VIEW['2x1'];
  const page = PAGE_BY_DISCIPLINE[options?.kind ?? 'nonprofit'];
  const visibility = options?.visibility ?? 'full';
  return {
    card: {
      key: card.key,
      page,
      title: card.title,
      group: 'programs',
      hasSummaryFace: true,
      fixed: false,
      minSize: { colSpan: 1, rowSpan: 1 },
      maxSize: { colSpan: 4, rowSpan: 2 },
      defaultSize: mapped.size,
      presets: ALL_PRESET_SIZES,
    },
    visibility,
    savedSize: mapped.size,
    size: mapped.size,
    sizeClass: mapped.sizeClass,
    lifted: false,
    controls: {
      arranging,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
      onRemove: null,
    },
  };
}

export function chartTestIdForStakeholderData(
  data: StakeholderCardResolvedData,
): string | undefined {
  return chartTestIdForPlot(data);
}

export function adaptStakeholderCardToStencil(
  card: StakeholderCardDefinition,
  data: StakeholderCardResolvedData,
  view?: StencilView,
  handlers?: StakeholderStencilHandlers,
): AdaptedStakeholderStencil {
  const summary = view?.visibility === 'summary';
  const payload = data.stencilPayload;

  if (payload) {
    return adaptStencilPayload(card, payload, summary, handlers);
  }

  const displayHeadline = data.headlineValue.trim() || 'Not recorded';

  if (data.chart) {
    const plotLabel =
      'ariaLabel' in data.chart && data.chart.ariaLabel ? data.chart.ariaLabel : card.title;
    return {
      kind: 'chart',
      model: {
        headline: {
          display: displayHeadline,
          unit: summary ? undefined : data.headlineUnit || undefined,
        },
        line: summary ? undefined : data.subline || card.source,
        plot: adaptLegacyChartPlot(data.chart, summary),
        plotLabel: summary ? card.title : plotLabel,
        zeroLine: card.emptyState.sentence,
      },
    };
  }

  return {
    kind: 'figure',
    model: {
      value: {
        display: displayHeadline,
        unit: summary ? undefined : data.headlineUnit || undefined,
      },
      line: summary ? 'Totals only.' : data.subline || card.source,
    },
  };
}

function mismatch(expected: string, actual: string): never {
  throw new Error(`Expected adapted stencil "${expected}", got "${actual}".`);
}

export function adaptStakeholderCardToCardStencil(
  card: StakeholderCardDefinition,
  data: StakeholderCardResolvedData,
  handlers?: StakeholderStencilHandlers,
): CardStencil {
  const kind: AdaptedStakeholderStencil['kind'] =
    data.stencilPayload?.kind ?? (data.chart ? 'chart' : 'figure');
  const resolve = (v: StencilView) => adaptStakeholderCardToStencil(card, data, v, handlers);

  switch (kind) {
    case 'figure':
      return {
        kind: 'figure',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'figure' ? a.model : mismatch('figure', a.kind);
        },
      };
    case 'actions':
      return {
        kind: 'actions',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'actions' ? a.model : mismatch('actions', a.kind);
        },
      };
    case 'feed':
      return {
        kind: 'feed',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'feed' ? a.model : mismatch('feed', a.kind);
        },
      };
    case 'pipeline':
      return {
        kind: 'pipeline',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'pipeline' ? a.model : mismatch('pipeline', a.kind);
        },
      };
    case 'calendar':
      return {
        kind: 'calendar',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'calendar' ? a.model : mismatch('calendar', a.kind);
        },
      };
    case 'chart':
      return {
        kind: 'chart',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'chart' ? a.model : mismatch('chart', a.kind);
        },
      };
    case 'checklist':
      return {
        kind: 'checklist',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'checklist' ? a.model : mismatch('checklist', a.kind);
        },
      };
    case 'roster':
      return {
        kind: 'roster',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'roster' ? a.model : mismatch('roster', a.kind);
        },
      };
    case 'goal':
      return {
        kind: 'goal',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'goal' ? a.model : mismatch('goal', a.kind);
        },
      };
    case 'setup':
      return {
        kind: 'setup',
        useModel: (v) => {
          const a = resolve(v);
          return a.kind === 'setup' ? a.model : mismatch('setup', a.kind);
        },
      };
  }
  return mismatch('known stencil', kind);
}
