/**
 * The seven expanded stencils: the in-place surface a card opens to over the dimmed grid,
 * declared as data like the ten closed faces (expanded_stencil_migration_plan.md, 1.A).
 * A card module names one kind and a model hook; the surface draws its header, lens bar
 * and body, so no feature writes its own expanded JSX. Writes leave through typed
 * callbacks the hook returns, which a feature wires to its `@api` mutations; an action
 * marked `confirm` asks first, so a human approves every governed write.
 */
import type { CardPopupFilter } from '../../cardCapture';
import type { CardDefinition, CardPage } from '../../gridTypes';
import type { V8BarData } from '../../v8Charts';
import type { V8Flow } from '../../v8Sankey';
import type { GanttLaneDatum } from '../../viewEvaluator';
import type { V8DonutPaceRow } from '../../viewFaceModel';
import type { V8PyramidTier } from '../../v8Pyramid';

/** The seven expanded stencils, in the order the gallery and the gate list them. */
export const EXPANDED_STENCIL_KINDS = [
  'graph-explorer',
  'creator-studio',
  'calendar-matrix',
  'kanban-board',
  'media-gallery',
  'dossier-split',
  'action-queue',
] as const;

export type ExpandedStencilKind = (typeof EXPANDED_STENCIL_KINDS)[number];

/** How wide the surface opens over the grid: 860, 980 or 1060 pixels at most. */
export type ExpandedStencilShape = 'compact' | 'ledger' | 'wide';

/** What a model hook is told about the surface it feeds. */
export interface ExpandedStencilContext {
  readonly card: CardDefinition;
  readonly page: CardPage;
  /** At `summary` the person sees totals only: the hook must not read names or notes. */
  readonly visibility: 'full' | 'summary';
  /** The slice or period the surface was opened at, from a closed face row. */
  readonly initialFilter?: CardPopupFilter;
  /** The organization the surface reads for. */
  readonly orgKey?: string | null;
  /** Folds the surface back into its card. */
  readonly collapse: () => void;
  /** Opens another card's surface in place of this one. */
  readonly open: (key: string) => void;
  /** Call after a write so sibling cards refresh. */
  readonly onDataMutated?: (keys?: readonly string[]) => void;
  /**
   * Who can act when this viewer can only look ("Finance"), or null when they can act. When
   * set, the surface draws no action, header action or confirm, and says who can act.
   */
  readonly readOnlyActor?: string | null;
}

export type ExpandedActionTone = 'primary' | 'outline' | 'quiet' | 'done';

/** A human approval step drawn inline before the action's callback runs. */
export interface ExpandedActionConfirm {
  /** The question, in the reader's words: "Send $4,200 to Sunrise Pantry?" */
  readonly prompt: string;
  readonly confirmLabel: string;
}

/** One button. It never writes by itself: it calls `onAction` with its id. */
export interface ExpandedAction {
  readonly id: string;
  readonly label: string;
  readonly tone: ExpandedActionTone;
  readonly disabled?: boolean;
  /** Set for governed writes (money, grants, publication): the surface asks first. */
  readonly confirm?: ExpandedActionConfirm;
}

/** What `onAction` is told: which action, on which item when it sits on a row. */
export interface ExpandedActionEvent {
  readonly actionId: string;
  readonly itemId?: string;
}

/** A chip choice: the lens bar (`lens`), the view switch (`view`) or a studio field. */
export interface ExpandedChipEvent {
  readonly groupId: string;
  readonly chipId: string;
}

/** The typed callbacks a model hook returns, wired to `@api` mutations by the feature. */
export interface ExpandedStencilHandlers {
  readonly onAction?: (event: ExpandedActionEvent) => void | Promise<void>;
  readonly onSelectChip?: (event: ExpandedChipEvent) => void;
  readonly onSelectItem?: (itemId: string) => void;
}

export interface ExpandedChip {
  readonly id: string;
  readonly label: string;
}

export interface ExpandedChipGroup {
  readonly chips: readonly ExpandedChip[];
  readonly activeId: string;
}

export interface ExpandedMetric {
  readonly label: string;
  readonly value: string;
  readonly delta?: string;
}

/** What every expanded model carries besides its body. */
export interface ExpandedModelBase {
  /** The headline figure beside the title: "$148,400". */
  readonly headline?: string;
  readonly headlineDelta?: string;
  /** One short status pill: "3 waiting". */
  readonly statusPill?: string;
  readonly lens?: ExpandedChipGroup;
  readonly views?: ExpandedChipGroup;
  readonly headerActions?: readonly ExpandedAction[];
  readonly handlers?: ExpandedStencilHandlers;
  /** The read is still loading. The surface draws a quiet placeholder. */
  readonly loading?: boolean;
  /** The read failed, said in the reader's words. */
  readonly error?: string;
  /** Said in place of the body when there is nothing to show. */
  readonly zeroLine: string;
}

export type ExpandedGraph =
  | { readonly kind: 'sankey'; readonly flow: V8Flow; readonly colHeaders: readonly string[] }
  | { readonly kind: 'bars'; readonly data: V8BarData; readonly channels?: readonly string[] }
  | {
      readonly kind: 'area';
      readonly points: readonly number[];
      readonly axis: readonly string[];
      readonly runwayMonths?: number;
      readonly runwayLabel?: string;
    }
  | {
      readonly kind: 'donut';
      readonly rings: readonly {
        readonly label: string;
        readonly pct: number;
        readonly valueLabel: string;
        readonly ofLabel?: string;
      }[];
      readonly pace?: number;
      readonly paceRow?: V8DonutPaceRow;
    }
  | {
      readonly kind: 'gantt';
      readonly lanes: readonly GanttLaneDatum[];
      readonly axis: readonly [string, string, string];
      readonly todayPct?: number;
    }
  | { readonly kind: 'pyramid'; readonly tiers: readonly V8PyramidTier[] };

export interface GraphExplorerModel extends ExpandedModelBase {
  readonly graph: ExpandedGraph | null;
  readonly callout: { readonly eyebrow: string; readonly value: string; readonly note: string };
  readonly metrics: readonly ExpandedMetric[];
}

export interface CreatorStudioModel extends ExpandedModelBase {
  readonly fields: readonly {
    readonly id: string;
    readonly label: string;
    readonly options: readonly ExpandedChip[];
    readonly activeId: string;
  }[];
  readonly preview: {
    readonly tag: string;
    readonly title: string;
    readonly subtitle: string;
    readonly imageUrl?: string;
    readonly facts: readonly { readonly label: string; readonly value: string }[];
  };
  readonly actions: readonly ExpandedAction[];
}

export interface CalendarMatrixModel extends ExpandedModelBase {
  readonly columns: readonly {
    readonly id: string;
    readonly dayLabel: string;
    readonly dateLabel: string;
    readonly today?: boolean;
    readonly events: readonly {
      readonly id: string;
      readonly time: string;
      readonly title: string;
      readonly tag: string;
      readonly accent?: boolean;
    }[];
  }[];
  readonly summary: string;
}

export interface KanbanBoardModel extends ExpandedModelBase {
  readonly lanes: readonly {
    readonly id: string;
    readonly title: string;
    readonly totalLabel: string;
    readonly active?: boolean;
    readonly cards: readonly {
      readonly id: string;
      readonly title: string;
      readonly subtitle: string;
      readonly amount: string;
      readonly tag: string;
    }[];
  }[];
}

export interface MediaGalleryModel extends ExpandedModelBase {
  readonly items: readonly {
    readonly id: string;
    readonly imageUrl?: string;
    readonly eyebrow: string;
    readonly title: string;
    readonly meta: string;
    readonly metric: string;
    readonly action: ExpandedAction;
  }[];
}

export interface DossierSplitModel extends ExpandedModelBase {
  readonly listTitle: string;
  readonly items: readonly {
    readonly id: string;
    readonly title: string;
    readonly sub: string;
    readonly badge: string;
  }[];
  readonly selectedId: string | null;
  readonly detail: {
    readonly eyebrow: string;
    readonly title: string;
    readonly subtitle: string;
    readonly pairs: readonly { readonly label: string; readonly value: string }[];
    readonly chat?: {
      readonly userMessage: string;
      readonly userMeta: string;
      readonly philMessage: string;
      readonly citations: readonly string[];
    };
    readonly actions: readonly ExpandedAction[];
  } | null;
}

export interface ActionQueueModel extends ExpandedModelBase {
  readonly kpis: readonly ExpandedMetric[];
  readonly rows: readonly {
    readonly id: string;
    readonly primary: string;
    readonly secondary: string;
    readonly chip: string;
    readonly amount: string;
    readonly amountSub?: string;
    readonly handoffNote?: string;
    readonly actions: readonly ExpandedAction[];
  }[];
}

/** Each expanded stencil's model, by kind. */
export interface ExpandedStencilModels {
  'graph-explorer': GraphExplorerModel;
  'creator-studio': CreatorStudioModel;
  'calendar-matrix': CalendarMatrixModel;
  'kanban-board': KanbanBoardModel;
  'media-gallery': MediaGalleryModel;
  'dossier-split': DossierSplitModel;
  'action-queue': ActionQueueModel;
}

/** What a card module declares as `expanded`: the kind, its width and the model hook. */
export type ExpandedCardStencil = {
  [K in ExpandedStencilKind]: {
    readonly kind: K;
    readonly shape?: ExpandedStencilShape;
    readonly useModel: (ctx: ExpandedStencilContext) => ExpandedStencilModels[K];
  };
}[ExpandedStencilKind];

/** A kind with its model, correlated, as the body switch reads it. */
export type ExpandedStencilView = {
  [K in ExpandedStencilKind]: { readonly kind: K; readonly model: ExpandedStencilModels[K] };
}[ExpandedStencilKind];
