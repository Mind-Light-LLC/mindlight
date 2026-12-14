/**
 * Map UI action bus.
 *
 * A typed window-event channel for driving the Discovery Map from outside the
 * feature (the voice agent, and LAM map_control TaskActions). Mirrors the Phil
 * UI action bus pattern (src/features/phil/runtime/philUiActionBus.ts): the
 * producer dispatches a typed action; DiscoveryMapShell subscribes in its own
 * effect and applies it to the model. This is the executor target referenced in
 * docs/engineering/VOICE_INTEGRATION_PLAN.md sec 4.3 / 5.2.
 *
 * All actions are read-only map manipulation. They must route through the model
 * (setDiscoveryMode, applyPrompt, flyTo*, ...) so the discovery-map
 * non-negotiables hold (3D globe, marker tiers, single search).
 */

import type { DiscoveryMapMode2 } from '../types';

export const MAP_UI_ACTION_EVENT = 'map-ui-action';

export type MapUiAction =
  | { type: 'fly_to_place'; place: string; label?: string }
  | { type: 'fly_to_coords'; center: [number, number]; zoom?: number; label?: string }
  | { type: 'search'; query: string }
  | { type: 'set_mode'; mode: DiscoveryMapMode2 }
  | { type: 'select_org'; id: string }
  | { type: 'reset' };

/** Dispatch a map UI action. No-op outside a browser (SSR / tests without DOM). */
export const dispatchMapUiAction = (action: MapUiAction): void => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MAP_UI_ACTION_EVENT, { detail: { action } }));
};

/**
 * Subscribe to map UI actions. Returns an unsubscribe function. Malformed events
 * (missing/invalid action payloads) are ignored.
 */
export const subscribeMapUiAction = (handler: (action: MapUiAction) => void): (() => void) => {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event): void => {
    const detail = (event as CustomEvent<{ action?: MapUiAction }>).detail;
    const action = detail?.action;
    if (action && typeof action.type === 'string') handler(action);
  };
  window.addEventListener(MAP_UI_ACTION_EVENT, listener);
  return () => window.removeEventListener(MAP_UI_ACTION_EVENT, listener);
};
