/**
 * Internal declarative face registry for dynamic Phil-authored and blueprint list cards
 * (`V8ViewCard`, `V8DevelopingCard`, `V8TaskCard`). Every `CardModule` remains hard-locked
 * to `stencil` + `expanded` (D-2026-12-12a); `CardFace` resolves these declarative payloads
 * by stencil reference without exposing any `Face` component escape hatch on `CardModule`.
 */
import type { CardStencil } from './stencils/stencilTypes';
import type { V8DevelopingCardProps } from './V8DevelopingCard';
import type { V8TaskCardProps } from './V8TaskCard';
import type { V8ViewCardProps } from './V8ViewCard';

export type DynamicCardFacePayload =
  | { readonly kind: 'view'; readonly props: Omit<V8ViewCardProps, 'visibility'> }
  | { readonly kind: 'developing'; readonly props: V8DevelopingCardProps }
  | { readonly kind: 'task'; readonly props: V8TaskCardProps };

const registry = new WeakMap<CardStencil, DynamicCardFacePayload>();

export function registerDynamicCardFace(
  stencil: CardStencil,
  payload: DynamicCardFacePayload,
): CardStencil {
  registry.set(stencil, payload);
  return stencil;
}

export function getDynamicCardFace(stencil: CardStencil): DynamicCardFacePayload | undefined {
  return registry.get(stencil);
}
