/**
 * Draws a card's face from its module: the stencil it declares, or the face it draws
 * itself. A stencil's model hook runs here, inside the card's cell, once per draw. Rows
 * open the pop-up at their item only where the card itself can open: never while
 * arranging, never on the copy that follows the pointer and never in a pop-up's picture.
 */
import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { CardSlot } from '../CardFrame';
import type { CardModule } from '../cardModule';
import { getDynamicCardFace } from '../customFaceRegistry';
import { V8DevelopingCard } from '../V8DevelopingCard';
import { V8TaskCard } from '../V8TaskCard';
import { V8ViewCard } from '../V8ViewCard';
import { ChartStencil } from './chartStencil';
import { FigureStencil, GoalStencil, SetupStencil } from './figureStencils';
import { ActionsStencil, FeedStencil, RosterStencil } from './listStencils';
import { CalendarStencil, ChecklistStencil, PipelineStencil } from './planStencils';
import { usePhoneScreen } from './stencilLayout';
import { useWorkspaceScale } from '../workspaceScale';
import type {
  CardStencil,
  StencilKind,
  StencilModels,
  StencilOpen,
  StencilProps,
  StencilView,
} from './stencilTypes';

/** Each stencil's component, by kind. */
export const STENCIL_DRAW: {
  readonly [K in StencilKind]: ComponentType<StencilProps<StencilModels[K]>>;
} = {
  figure: FigureStencil,
  actions: ActionsStencil,
  feed: FeedStencil,
  pipeline: PipelineStencil,
  calendar: CalendarStencil,
  chart: ChartStencil,
  checklist: ChecklistStencil,
  roster: RosterStencil,
  goal: GoalStencil,
  setup: SetupStencil,
};

/** Any stencil's component, for drawing the one a module names. */
type AnyStencilDraw = ComponentType<StencilProps<StencilModels[StencilKind]>>;

/**
 * What a model hook is told about the face it feeds: whether a stale line sits over it,
 * and whether it is on a phone's screen.
 */
export function stencilView(
  slot: Pick<CardSlot, 'size' | 'sizeClass' | 'visibility'>,
  stale = false,
  phone = false,
  metrics?: { rowHeight: number; gap: number; scale: number },
): StencilView {
  return {
    size: slot.size,
    sizeClass: slot.sizeClass,
    visibility: slot.visibility === 'summary' ? 'summary' : 'full',
    ...(stale ? { stale: true } : {}),
    ...(phone ? { phone: true } : {}),
    ...(metrics ? { rowHeight: metrics.rowHeight, gap: metrics.gap, scale: metrics.scale } : {}),
  };
}

/** Whether a face's rows can open: the card is placed, held still and not being arranged. */
export function stencilCanOpen(slot: Pick<CardSlot, 'lifted' | 'controls'>): boolean {
  return !slot.lifted && !slot.controls.arranging;
}

export interface StencilFaceProps {
  readonly stencil: CardStencil;
  readonly slot: CardSlot;
  readonly icon: LucideIcon;
  /** Opens the card's pop-up, at a row's item when a row is pressed. */
  readonly open?: StencilOpen;
  /** The frame draws its stale line over the face. */
  readonly stale?: boolean;
}

/** One card's stencil, its model read for this size and this person's visibility. */
export function StencilFace({ stencil, slot, icon, open, stale }: StencilFaceProps) {
  const phone = usePhoneScreen();
  const wsScale = useWorkspaceScale();
  const view = stencilView(slot, stale, phone, wsScale.active ? wsScale : undefined);
  const model = stencil.useModel(view);
  const Draw = STENCIL_DRAW[stencil.kind] as AnyStencilDraw;
  return (
    <Draw model={model} view={view} icon={icon} open={stencilCanOpen(slot) ? open : undefined} />
  );
}

/** What `CardFace` is drawn with. */
export interface CardFaceDrawProps {
  readonly module: CardModule;
  readonly slot: CardSlot;
  readonly open?: StencilOpen;
  /** The frame draws its stale line over the face, so a stencil draws less. */
  readonly stale?: boolean;
}

/** A card's face, always rendered from its declared V8 stencil (D-2026-12-12a). */
export function CardFace({ module, slot, open, stale }: CardFaceDrawProps) {
  const dynamic = getDynamicCardFace(module.stencil);
  if (dynamic) {
    if (dynamic.kind === 'view') {
      return <V8ViewCard {...dynamic.props} visibility={slot.visibility} />;
    }
    if (dynamic.kind === 'developing') {
      return <V8DevelopingCard {...dynamic.props} />;
    }
    return <V8TaskCard {...dynamic.props} visibility={slot.visibility} />;
  }
  return (
    <StencilFace
      stencil={module.stencil}
      slot={slot}
      icon={module.icon}
      open={open}
      stale={stale}
    />
  );
}
