/**
 * The card module contract: what a page lists for each card it can show, and what the
 * generic card page draws from it (spec.md, "The card", "The pop-up"). One module ties a
 * card's definition to its icon, the hook that reads its state from the page's data, its
 * closed V8 `stencil`, and its in-place V8 `expanded` stencil. A borrowed card is the same
 * module placed on another page, so Home lists the Finances runway module unchanged.
 */
import type { LucideIcon } from 'lucide-react';
import type { CardCaptureAction } from './cardCapture';
import type { CardState } from './CardFrame';
import { cardCatalog, placementKey } from './cardLayout';
import type { CardViewer } from './cardVisibility';
import type { CardCatalog, CardDefinition, CardPage } from './gridTypes';
import type { CardStencil } from './stencils/stencilTypes';
import type { ExpandedCardStencil } from './stencils/expanded/expandedTypes';

/** The pop-up sizes on the repo's `Modal`: `lg` for a glance, `wide` or `full` for a workbench. */
export type CardPopupSize = 'lg' | 'wide' | 'full';

export interface CardPopupSpec {
  size: CardPopupSize;
  /** One sentence under the name, in Phil's voice. */
  sentence?: string;
  /** Where the numbers come from, in the reader's words. Left out when the body says so. */
  source?: string;
  /** Draw the card's face at full size above the body. Off unless the face is a picture. */
  picture?: boolean;
}

/**
 * Every workspace card declares a closed V8 `stencil` and an in-place V8 `expanded` stencil.
 * Legacy `Face` and `Popup` escape hatches are locked out under D-2026-12-12a.
 */
export interface CardModule {
  card: CardDefinition;
  icon: LucideIcon;
  popup: CardPopupSpec;
  /** Reads the card's state from the page's data. A hook, called inside the card's own cell. */
  useCardState: () => CardState;
  /** Who can act when this viewer can only look ("Finance"). Null when they can act. */
  viewOnly?: (viewer: CardViewer) => string | null;
  /** How authorized users add or edit details for this card (falls back to workspace default). */
  capture?: CardCaptureAction;
  /** One of the ten closed card stencils, drawn from data. */
  stencil: CardStencil;
  /** One of the seven expanded stencils, drawn in place over the dimmed grid. */
  expanded: ExpandedCardStencil;
}

/** Alias kept for callers that reference `StencilCardModule` explicitly. */
export type StencilCardModule = CardModule;

/** A page's modules by the key each is saved under there, with the catalog the grid reads. */
export interface CardRegistry {
  page: CardPage;
  modules: ReadonlyMap<string, CardModule>;
  catalog: CardCatalog;
}

/** A page's registry. A repeated key keeps its first module, as the catalog keeps its first card. */
export function cardRegistry(page: CardPage, modules: readonly CardModule[]): CardRegistry {
  const byKey = new Map<string, CardModule>();
  for (const module of modules) {
    const key = placementKey(module.card, page);
    if (!byKey.has(key)) byKey.set(key, module);
  }
  const cards = [...byKey.values()].map((module) => module.card);
  return { page, modules: byKey, catalog: cardCatalog(page, cards) };
}
