import type { CatalogIconName, StakeholderCardFrameStatus } from '@api';
import type { CardPopupFilter } from '../grid/cardCapture';
import type {
  CalendarModel,
  ChartSlice,
  ChecklistState,
  RosterModel,
  SetupModel,
  StencilItem,
  StencilNumber,
  StencilStatus,
  StencilTone,
} from '../grid/stencils';
import type { V8Flow } from '../grid/v8Sankey';
import type { GanttLaneDatum } from '../grid/viewEvaluator';

export type StakeholderCardFrameState = StakeholderCardFrameStatus;

export type StakeholderChartPlotPayload =
  | {
      readonly variant: 'bars';
      readonly columns: readonly { readonly label: string; readonly values: readonly number[] }[];
      readonly slots?: number;
      readonly series?: readonly string[];
    }
  | {
      readonly variant: 'area';
      readonly points: readonly number[];
      readonly axis?: readonly string[];
    }
  | {
      readonly variant: 'spark';
      readonly points: readonly number[];
    }
  | {
      readonly variant: 'strip';
      readonly parts: readonly (ChartSlice & { readonly value: number })[];
    }
  | {
      readonly variant: 'donut';
      readonly rings: readonly (ChartSlice & { readonly pct: number })[];
    }
  | {
      readonly variant: 'meters';
      readonly rows: readonly (ChartSlice & { readonly value: number; readonly max: number })[];
    }
  | {
      readonly variant: 'sankey';
      readonly flow: V8Flow;
    }
  | {
      readonly variant: 'gantt';
      readonly lanes: readonly GanttLaneDatum[];
      readonly axis: readonly [string, string, string];
      readonly todayPct?: number;
    };

export type StakeholderStencilPayload =
  | {
      readonly kind: 'figure';
      readonly value: StencilNumber;
      readonly status?: StencilStatus;
      readonly line: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'actions';
      readonly total: number;
      readonly unit: string;
      readonly items: readonly (StencilItem & { readonly iconName?: CatalogIconName })[];
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'feed';
      readonly entries: readonly (StencilItem & { readonly at: string; readonly when: string })[];
      readonly span: string;
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'pipeline';
      readonly stages: readonly {
        readonly id: string;
        readonly label: string;
        readonly count: number;
        readonly amount?: string;
      }[];
      readonly line: string;
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'calendar';
      readonly week: CalendarModel['week'];
      readonly entries: CalendarModel['entries'];
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'chart';
      readonly headline: StencilNumber;
      readonly status?: StencilStatus;
      readonly line?: string;
      readonly plot: StakeholderChartPlotPayload;
      readonly plotLabel: string;
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'checklist';
      readonly done: number;
      readonly total: number;
      readonly items: readonly (StencilItem & {
        readonly state: ChecklistState;
        readonly due?: string;
      })[];
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'roster';
      readonly total: number;
      readonly unit: string;
      readonly members: RosterModel['members'];
      readonly byStatus: RosterModel['byStatus'];
      readonly zeroLine: string;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'goal';
      readonly value: StencilNumber;
      readonly target: string;
      readonly pct: number;
      readonly line?: string;
      readonly status?: StencilStatus;
      readonly actionLabel?: string;
      readonly actionTarget?: CardPopupFilter;
    }
  | {
      readonly kind: 'setup';
      readonly title: string;
      readonly message: string;
      readonly startLabel: string;
      readonly actionTarget?: string;
      readonly steps?: SetupModel['steps'];
    };

export function makeStencilNumber(display: string, unit?: string, zero?: boolean): StencilNumber {
  return {
    display,
    ...(unit ? { unit } : {}),
    ...(zero !== undefined ? { zero } : {}),
  };
}

export function makeStencilStatus(label: string, tone: StencilTone): StencilStatus {
  return { label, tone };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function buildWeekStrip(
  anchorIso: string,
  datedItems: ReadonlyArray<{ readonly date: string }>,
): CalendarModel['week'] {
  const parsed = Date.parse(anchorIso);
  const baseDate = Number.isFinite(parsed) ? new Date(parsed) : new Date('2026-12-08T00:00:00Z');
  const startUtcMs = Date.UTC(
    baseDate.getUTCFullYear(),
    baseDate.getUTCMonth(),
    baseDate.getUTCDate(),
  );
  const counts = new Map<string, number>();
  for (const item of datedItems) {
    const key = item.date.slice(0, 10);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from({ length: 7 }, (_, idx) => {
    const dt = new Date(startUtcMs + idx * 86_400_000);
    const isoDate = dt.toISOString().slice(0, 10);
    return {
      date: isoDate,
      weekday: WEEKDAYS[dt.getUTCDay()] ?? 'Mon',
      day: dt.getUTCDate(),
      count: counts.get(isoDate) ?? 0,
      ...(idx === 0 ? { today: true } : {}),
    };
  });
}
