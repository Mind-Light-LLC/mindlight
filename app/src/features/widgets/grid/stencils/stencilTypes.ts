/**
 * The card stencils: ten standard faces a card declares as data instead of drawing its
 * own (Dishant, 2026-12-07). A card module names one stencil and a model hook; the
 * stencil draws it at every size, for a person who sees totals only, and inside the
 * frame's five states. The map of today's faces to these ten is in README.md here.
 *
 * Rules every stencil keeps (and its tests prove): each row is a button that opens the
 * card's pop-up at that item; at most one solid button, at the bottom; a confirmed zero
 * is said in words; a row never approves or writes; no raw id is ever a title.
 */
import type { LucideIcon } from 'lucide-react';
import type { CardPopupFilter } from '../cardCapture';
import type { CardSize, CardSizeClass } from '../gridTypes';
import type { GanttLaneDatum } from '../viewEvaluator';
import type { V8Flow } from '../v8Sankey';

/** The ten stencils, in the order the gallery and the gate list them. */
export const STENCIL_KINDS = [
  'figure',
  'actions',
  'feed',
  'pipeline',
  'calendar',
  'chart',
  'checklist',
  'roster',
  'goal',
  'setup',
] as const;

export type StencilKind = (typeof STENCIL_KINDS)[number];

/** Where a row, stage, day or the card's one button opens the card's pop-up. */
export type StencilTarget = CardPopupFilter;

/** Opens the card's pop-up, at a target when one is given. */
export type StencilOpen = (target?: StencilTarget) => void;

/**
 * What a model hook is told about the face it feeds. At `summary` the person sees totals
 * and counts only: the hook must not read names, notes or account detail, and the
 * stencil draws no item rows (access.md, "See").
 */
export interface StencilView {
  readonly size: CardSize;
  readonly sizeClass: CardSizeClass;
  readonly visibility: 'full' | 'summary';
  /** The frame draws its stale line over this face, so the face has that much less room. */
  readonly stale?: boolean;
  /**
   * A phone's screen (under 640px): every button is a 44px target, the frame's header
   * too, so the face has less room, and the calendar's days are drawn still.
   */
  readonly phone?: boolean;
  /** Optional viewport-scaled row height, cell gap, and UI scale factor from useWorkspaceScale. */
  readonly rowHeight?: number;
  readonly gap?: number;
  readonly scale?: number;
}

/** A status chip's tone. The workspace accent is never a chip tone. */
export type StencilTone = 'ok' | 'warn' | 'quiet' | 'danger';

export interface StencilStatus {
  readonly label: string;
  readonly tone: StencilTone;
}

/** The card's one button, drawn at the bottom when the card has room. It only opens. */
export interface StencilAction {
  readonly label: string;
  /** Opens the card's pop-up here. Left out, it opens the pop-up as the card does. */
  readonly target?: StencilTarget;
}

/** One thing a row stands for. Its `id` opens it and is never shown. */
export interface StencilItem {
  readonly id: string;
  /** The item's name in the reader's words, never a raw id. */
  readonly title: string;
  /** One short line under the title. */
  readonly detail?: string;
  readonly status?: StencilStatus;
}

/** A number as it reads, and whether it is a confirmed zero. */
export interface StencilNumber {
  /** Formatted for reading: "$12,400", "14", "3.2". */
  readonly display: string;
  /** True when the number is a confirmed zero. The face then says so in words. */
  readonly zero?: boolean;
  readonly unit?: string;
}

/** One label/value fact row shown when a figure or goal card spans two rows. */
export interface StencilDetailRow {
  readonly label: string;
  readonly value: string;
}

/** figure: one number, unit, one status pill, one line. */
export interface FigureModel {
  readonly value: StencilNumber;
  readonly status?: StencilStatus;
  readonly line: string;
  /** Optional breakdown facts shown when the card is two rows tall. */
  readonly details?: readonly StencilDetailRow[];
  readonly action?: StencilAction;
}

/** actions: things waiting on someone. Each row opens that item. */
export interface ActionsModel {
  /** Everything waiting, which may be more than the rows drawn. */
  readonly total: number;
  /** What the total counts: "waiting on you", "to approve". */
  readonly unit: string;
  readonly items: readonly (StencilItem & { readonly icon?: LucideIcon })[];
  /** Said when the total is a confirmed zero: "Nothing is waiting on you." */
  readonly zeroLine: string;
  readonly action?: StencilAction;
}

/** Person, volunteer, or agent credited on a feed entry. */
export interface FeedActor {
  readonly name: string;
  readonly avatarUrl?: string | null;
  readonly role?: string | null;
  readonly isAgent?: boolean;
}

/** One proportional discipline segment in a feed's split bar. */
export interface FeedSplitSegment {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly color: string;
}

/** feed: what changed, newest first, each with a time. */
export interface FeedModel {
  readonly entries: readonly (StencilItem & {
    /** When it changed, ISO 8601. Orders the rows, newest first. */
    readonly at: string;
    /** The time as the row says it: "2h ago", "Mon". */
    readonly when: string;
    /** Optional person, volunteer, or agent portrait/initials for the row lead. */
    readonly actor?: FeedActor;
    /** Optional canonical discipline accent hex tinting the actor ring and discipline dot. */
    readonly disciplineColor?: string;
    /** Optional plain-language discipline label ("Grants", "Donors", "Finances"). */
    readonly disciplineLabel?: string;
  })[];
  /** The span the feed covers, for the summary count: "this week". */
  readonly span: string;
  readonly zeroLine: string;
  /** Optional concise 1-sentence Phil summary rendered above the discipline split bar. */
  readonly brief?: string;
  /** Optional proportional discipline color split bar rendered beneath the brief. */
  readonly split?: readonly FeedSplitSegment[];
  readonly action?: StencilAction;
}

/** pipeline: stages with counts or amounts. A stage opens the pop-up at that stage. */
export interface PipelineModel {
  readonly stages: readonly {
    readonly id: string;
    readonly label: string;
    readonly count: number;
    /** The money in the stage, as it reads: "$42K". */
    readonly amount?: string;
  }[];
  /** What the whole pipeline holds: "$84K in 12 asks". */
  readonly line: string;
  readonly zeroLine: string;
  readonly action?: StencilAction;
}

/** calendar: a week strip and the dated rows under it. */
export interface CalendarModel {
  /** Seven days. A day with items opens the pop-up at that day. */
  readonly week: readonly {
    /** ISO date, yyyy-mm-dd. */
    readonly date: string;
    /** Short weekday as drawn: "Mon". */
    readonly weekday: string;
    readonly day: number;
    readonly count: number;
    readonly today?: boolean;
  }[];
  readonly entries: readonly (StencilItem & {
    readonly date: string;
    /** The date as the row says it: "Today", "Fri 12". */
    readonly when: string;
  })[];
  readonly zeroLine: string;
  readonly action?: StencilAction;
}

/** The chart kinds today's faces draw, each from the V8 parts. */
export const CHART_VARIANTS = [
  'bars',
  'area',
  'spark',
  'donut',
  'meters',
  'strip',
  'sankey',
  'gantt',
] as const;
export type ChartVariant = (typeof CHART_VARIANTS)[number];

/** A legend or meter row that opens the pop-up at its slice. */
export interface ChartSlice {
  readonly id: string;
  readonly label: string;
  /** The slice as it reads: "$12K", "4 of 9". */
  readonly display: string;
}

export type ChartPlot =
  | {
      readonly variant: 'bars';
      /** One column per period; several values stack. */
      readonly columns: readonly { readonly label: string; readonly values: readonly number[] }[];
      /** Columns still to come, drawn empty. */
      readonly slots?: number;
      readonly series?: readonly string[];
    }
  | {
      readonly variant: 'area';
      readonly points: readonly number[];
      readonly axis?: readonly string[];
    }
  | { readonly variant: 'spark'; readonly points: readonly number[] }
  | {
      /** Share of a whole as one flat strip, with a legend row per part. */
      readonly variant: 'strip';
      readonly parts: readonly (ChartSlice & { readonly value: number })[];
    }
  | {
      readonly variant: 'donut';
      /** Up to three rings, each a share of its own whole, 0 to 100. */
      readonly rings: readonly (ChartSlice & { readonly pct: number })[];
    }
  | {
      readonly variant: 'meters';
      readonly rows: readonly (ChartSlice & { readonly value: number; readonly max: number })[];
    }
  | { readonly variant: 'sankey'; readonly flow: V8Flow }
  | {
      readonly variant: 'gantt';
      readonly lanes: readonly GanttLaneDatum[];
      readonly axis: readonly [string, string, string];
      readonly todayPct?: number;
    };

/** chart: a headline and one chart. */
export interface ChartModel {
  readonly headline: StencilNumber;
  readonly status?: StencilStatus;
  readonly line?: string;
  readonly plot: ChartPlot;
  /** What the chart shows, for a screen reader: "Income by month, January to June." */
  readonly plotLabel: string;
  /** Said in place of the chart when there is nothing to plot. */
  readonly zeroLine: string;
  readonly action?: StencilAction;
}

export type ChecklistState = 'done' | 'due' | 'todo' | 'blocked';

/** checklist: progress and the items left. */
export interface ChecklistModel {
  readonly done: number;
  readonly total: number;
  readonly items: readonly (StencilItem & {
    readonly state: ChecklistState;
    /** The due date as the row says it: "Fri 12". */
    readonly due?: string;
  })[];
  readonly zeroLine: string;
  readonly action?: StencilAction;
}

/** roster: people or organisations, each with a status chip. */
export interface RosterModel {
  readonly total: number;
  /** What the total counts: "volunteers", "partners". */
  readonly unit: string;
  readonly members: readonly (StencilItem & {
    readonly status: StencilStatus;
    readonly kind?: 'person' | 'organization';
  })[];
  /** Counts by status, the summary face's whole content. */
  readonly byStatus: readonly (StencilStatus & { readonly count: number })[];
  readonly zeroLine: string;
  readonly action?: StencilAction;
}

/** goal: a ring of progress against a target. */
export interface GoalModel {
  readonly value: StencilNumber;
  /** The target as it reads: "of $50,000". */
  readonly target: string;
  /** Progress, 0 to 100. Over 100 draws a full ring and says the number. */
  readonly pct: number;
  readonly line?: string;
  readonly status?: StencilStatus;
  /** Optional pace or breakdown rows shown when the card is two rows tall. */
  readonly details?: readonly StencilDetailRow[];
  readonly action?: StencilAction;
}

/** setup: a card whose job is to start something: connect, import, start. */
export interface SetupModel {
  readonly title: string;
  readonly message: string;
  /** The one solid button. Starting is not a governed write; it opens the flow. */
  readonly start: { readonly label: string; readonly run: () => void };
  /** Steps already known, drawn as a short list. */
  readonly steps?: readonly { readonly label: string; readonly done: boolean }[];
}

/** Each stencil's model, by kind. */
export interface StencilModels {
  figure: FigureModel;
  actions: ActionsModel;
  feed: FeedModel;
  pipeline: PipelineModel;
  calendar: CalendarModel;
  chart: ChartModel;
  checklist: ChecklistModel;
  roster: RosterModel;
  goal: GoalModel;
  setup: SetupModel;
}

/**
 * What a card module declares in place of `Face`: the stencil and the hook that reads its
 * model. The hook runs inside the card's cell, once per draw, like `useCardState`.
 */
export type CardStencil = {
  [K in StencilKind]: {
    readonly kind: K;
    readonly useModel: (view: StencilView) => StencilModels[K];
  };
}[StencilKind];

/** What every stencil component is drawn with. */
export interface StencilProps<M> {
  readonly model: M;
  readonly view: StencilView;
  /** The card's icon, for rows that have none of their own. */
  readonly icon: LucideIcon;
  /** Opens the pop-up. Left out while arranging, in the tray and in a pop-up's picture. */
  readonly open?: StencilOpen;
}
