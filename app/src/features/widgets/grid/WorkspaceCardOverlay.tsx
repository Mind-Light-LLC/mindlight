/**
 * What opens when a card is opened on a card page. Under D-2026-12-12a, every card
 * declares an `expanded` V8 stencil and opens in place through `ExpandedStencilSurface`
 * as the sole card-open surface (legacy `CardPopup`/`CanonicalCardPopup` removed).
 */
import { useMemo } from 'react';
import { cardAccessViewOnly } from './cardAccessPolicy';
import type { CardPopupFilter } from './cardCapture';
import type { CardModule } from './cardModule';
import { cardVisibility, type CardViewer } from './cardVisibility';
import type { CrossWorkspaceCardLink, WorkspaceTabNavigator } from './crossWorkspaceHop';
import { ExpandedStencilSurface } from './stencils/expanded/ExpandedStencilSurface';
import type {
  ExpandedCardStencil,
  ExpandedStencilContext,
} from './stencils/expanded/expandedTypes';

/**
 * Expanded stencils are now the sole card-open surface for all organizations (D-2026-12-12a).
 * Kept exported for callers that previously queried the rollout gate.
 */
export function resolveExpandedStencilGate(_orgKey?: string | null, explicit?: boolean): boolean {
  return explicit ?? true;
}

export interface WorkspaceCardOverlayProps {
  /** The open card, or null when none is open. */
  module: CardModule | null;
  from: CardModule | null;
  initialFilter?: CardPopupFilter;
  viewer: CardViewer;
  orgKey: string | null | undefined;
  onClose: () => void;
  onBack: () => void;
  onOpen: (key: string) => void;
  onAskPhil?: (module: CardModule) => void;
  resolveConnectedLinks?: (module: CardModule) => readonly CrossWorkspaceCardLink[];
  canonicalWorkbench?: boolean;
  onNavigateWorkspaceTab?: WorkspaceTabNavigator;
  /** Retained for caller compatibility; ExpandedStencilSurface is always active. */
  expandedStencil?: boolean;
}

function InPlaceExpanded({
  module,
  stencil,
  viewer,
  orgKey,
  initialFilter,
  onClose,
  onOpen,
  onAskPhil,
}: {
  module: CardModule;
  stencil: ExpandedCardStencil;
  viewer: CardViewer;
  orgKey: string | null | undefined;
  initialFilter?: CardPopupFilter;
  onClose: () => void;
  onOpen: (key: string) => void;
  onAskPhil?: (module: CardModule) => void;
}) {
  const { card } = module;
  const context = useMemo<ExpandedStencilContext>(
    () => ({
      card,
      page: card.page,
      visibility: cardVisibility(card, viewer) === 'summary' ? 'summary' : 'full',
      initialFilter,
      orgKey,
      readOnlyActor: cardAccessViewOnly(card, viewer) ?? module.viewOnly?.(viewer) ?? null,
      collapse: onClose,
      open: onOpen,
    }),
    [card, module, viewer, initialFilter, orgKey, onClose, onOpen],
  );
  return (
    <ExpandedStencilSurface
      stencil={stencil}
      context={context}
      title={card.title}
      icon={module.icon}
      page={card.page}
      onAskPhil={onAskPhil ? () => onAskPhil(module) : undefined}
    />
  );
}

export function WorkspaceCardOverlay(props: WorkspaceCardOverlayProps) {
  const { module, viewer, orgKey, onClose } = props;
  if (!module) return null;
  return (
    <InPlaceExpanded
      key={`${module.card.page}.${module.card.key}`}
      module={module}
      stencil={module.expanded}
      viewer={viewer}
      orgKey={orgKey}
      initialFilter={props.initialFilter}
      onClose={onClose}
      onOpen={props.onOpen}
      onAskPhil={props.onAskPhil}
    />
  );
}
