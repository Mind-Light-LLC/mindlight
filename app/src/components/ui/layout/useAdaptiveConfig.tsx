/**
 * useAdaptiveConfig: device-aware layout manifest for a component, with an AI
 * adaptation pass on unusual viewports. Extracted from AdaptiveWrappers.tsx
 * when the rest of that unadopted wrapper library was deleted.
 */

import { useMemo, useEffect, useState } from 'react';
import { useDevice } from '@contexts/DeviceContext';
import { getComponentManifest, requestSpatialLayoutAdaptation } from '@lib/spatialUi';

/**
 * Hook to get component-specific adaptive configuration
 */
export const useAdaptiveConfig = (componentName) => {
  const device = useDevice();
  const [aiAdaptation, setAiAdaptation] = useState(null);

  // Get base manifest from spatial UI registry
  const baseManifest = useMemo(
    () => getComponentManifest(componentName, device.profile.id),
    [componentName, device.profile.id],
  );

  // Check for AI adaptations on unusual viewports
  useEffect(() => {
    const isUnusualViewport =
      // Phone in landscape with narrow height
      (device.capabilities.isMobileDevice &&
        device.viewport.isLandscape &&
        device.viewport.height < 500) ||
      // Very narrow desktop window
      (!device.capabilities.isMobileDevice && device.viewport.width < 600) ||
      // Square-ish aspect ratio (unusual)
      (device.viewport.aspectRatio > 0.9 &&
        device.viewport.aspectRatio < 1.1 &&
        device.viewport.width > 500);

    if (isUnusualViewport && !aiAdaptation) {
      requestSpatialLayoutAdaptation({
        viewport: device.viewport,
        capabilities: device.capabilities,
        currentPage: window.location.pathname,
        activeComponents: [componentName],
      }).then((decision) => {
        if (decision && !decision.useStandard) {
          setAiAdaptation(decision.adaptations?.[componentName] || null);
        }
      });
    }
  }, [device.viewport, device.capabilities, componentName, aiAdaptation]);

  // Merge base manifest with AI adaptations
  return useMemo(
    () => ({
      ...baseManifest,
      ...(aiAdaptation || {}),
      _device: device.profile.id,
      _isAIAdapted: !!aiAdaptation,
    }),
    [baseManifest, aiAdaptation, device.profile.id],
  );
};
