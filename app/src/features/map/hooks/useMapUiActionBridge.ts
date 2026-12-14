import { useEffect } from 'react';
import { subscribeMapUiAction } from '../utils/mapUiActionBus';
import { ZOOM_FOR_TIER } from '../utils/discoveryMapManifest';
import type { DiscoveryMapModel } from './useDiscoveryMapModel';

/**
 * Bridge the map UI action bus to a model instance.
 *
 * External drivers (the voice agent, LAM map_control TaskActions) dispatch
 * read-only map actions; this applies them through the model so the
 * discovery-map non-negotiables hold (3D globe, marker tiers, single search).
 * See docs/engineering/VOICE_INTEGRATION_PLAN.md sec 4.3.
 */
export const useMapUiActionBridge = (model: DiscoveryMapModel): void => {
  useEffect(
    () =>
      subscribeMapUiAction((action) => {
        switch (action.type) {
          case 'fly_to_place':
            void model.flyToPlace(action.place);
            break;
          case 'fly_to_coords':
            model.flyToCoords(action.center, action.zoom ?? ZOOM_FOR_TIER.local);
            break;
          case 'search':
            model.applyPrompt(action.query);
            break;
          case 'set_mode':
            model.setDiscoveryMode(action.mode);
            break;
          case 'select_org':
            model.setSelectedId(action.id);
            break;
          case 'reset':
            model.resetFilters();
            break;
        }
      }),
    [model],
  );
};
