import type { StakeholderCardDefinition } from '@api';
import type { CardPopupFilter } from '../grid/cardCapture';
import type {
  ActionsModel,
  CalendarModel,
  ChartModel,
  ChecklistModel,
  FeedModel,
  FigureModel,
  GoalModel,
  PipelineModel,
  RosterModel,
  SetupModel,
} from '../grid/stencils';
import { CATALOG_ICON_MAP } from './stakeholderCardIcons';
import { adaptChartPlotFromPayload } from './stakeholderChartAdapter';
import type { StakeholderStencilPayload } from './stakeholderStencilModels';

export type AdaptedStakeholderStencil =
  | { readonly kind: 'figure'; readonly model: FigureModel }
  | { readonly kind: 'actions'; readonly model: ActionsModel }
  | { readonly kind: 'feed'; readonly model: FeedModel }
  | { readonly kind: 'pipeline'; readonly model: PipelineModel }
  | { readonly kind: 'calendar'; readonly model: CalendarModel }
  | { readonly kind: 'chart'; readonly model: ChartModel }
  | { readonly kind: 'checklist'; readonly model: ChecklistModel }
  | { readonly kind: 'roster'; readonly model: RosterModel }
  | { readonly kind: 'goal'; readonly model: GoalModel }
  | { readonly kind: 'setup'; readonly model: SetupModel };

export interface StakeholderStencilHandlers {
  readonly onSetupStart?: (
    actionTarget: string | undefined,
    card: StakeholderCardDefinition,
  ) => void;
}

function optAction(
  summary: boolean,
  p: { readonly actionLabel?: string; readonly actionTarget?: CardPopupFilter },
) {
  return !summary && p.actionLabel ? { label: p.actionLabel, target: p.actionTarget } : undefined;
}

export function adaptStencilPayload(
  card: StakeholderCardDefinition,
  payload: StakeholderStencilPayload,
  summary: boolean,
  handlers?: StakeholderStencilHandlers,
): AdaptedStakeholderStencil {
  switch (payload.kind) {
    case 'figure':
      return {
        kind: 'figure',
        model: {
          value: payload.value,
          status: payload.status,
          line: summary ? 'Totals only.' : payload.line,
          action: optAction(summary, payload),
        },
      };
    case 'actions':
      return {
        kind: 'actions',
        model: {
          total: payload.total,
          unit: payload.unit,
          items: summary
            ? []
            : payload.items.map((item) => ({
                id: item.id,
                title: item.title,
                detail: item.detail,
                status: item.status,
                icon: item.iconName ? CATALOG_ICON_MAP[item.iconName] : undefined,
              })),
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'feed':
      return {
        kind: 'feed',
        model: {
          // Preserve entries.length under summary visibility because FeedStencil reads model.entries.length for its summary count.
          entries: summary
            ? payload.entries.map((entry, idx) => ({
                id: `summary-${idx}`,
                title: 'Activity item',
                at: entry.at,
                when: '',
              }))
            : payload.entries,
          span: payload.span,
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'pipeline':
      return {
        kind: 'pipeline',
        model: {
          stages: payload.stages,
          line: summary ? 'Totals only.' : payload.line,
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'calendar':
      return {
        kind: 'calendar',
        model: {
          week: payload.week,
          entries: summary ? [] : payload.entries,
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'chart':
      return {
        kind: 'chart',
        model: {
          headline: summary
            ? {
                display: payload.headline.display,
                ...(payload.headline.zero !== undefined ? { zero: payload.headline.zero } : {}),
              }
            : payload.headline,
          status: payload.status,
          line: summary ? undefined : payload.line,
          plot: adaptChartPlotFromPayload(payload.plot, summary),
          plotLabel: summary ? card.title : payload.plotLabel,
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'checklist':
      return {
        kind: 'checklist',
        model: {
          done: payload.done,
          total: payload.total,
          items: summary ? [] : payload.items,
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'roster':
      return {
        kind: 'roster',
        model: {
          total: payload.total,
          unit: payload.unit,
          members: summary ? [] : payload.members,
          byStatus: payload.byStatus,
          zeroLine: payload.zeroLine,
          action: optAction(summary, payload),
        },
      };
    case 'goal':
      return {
        kind: 'goal',
        model: {
          value: payload.value,
          target: payload.target,
          pct: payload.pct,
          line: summary ? undefined : payload.line,
          status: payload.status,
          action: optAction(summary, payload),
        },
      };
    case 'setup':
      return {
        kind: 'setup',
        model: {
          title: summary ? card.title : payload.title,
          message: summary ? 'Totals only.' : payload.message,
          start: {
            label: payload.startLabel,
            run: () =>
              handlers?.onSetupStart?.(payload.actionTarget ?? card.emptyState.actionTarget, card),
          },
          steps: summary ? undefined : payload.steps,
        },
      };
    default: {
      const exhaustive: never = payload;
      throw new Error(`Unsupported stencil payload: ${String(exhaustive)}`);
    }
  }
}
