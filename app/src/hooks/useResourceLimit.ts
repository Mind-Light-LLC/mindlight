import { useMemo } from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';

/**
 * useResourceLimit
 *
 * A reusable hook that checks whether the current nonprofit can create
 * more of a given resource (events, campaigns, programs) based on their
 * tier limits and the current count.
 *
 * Usage:
 *   const { canCreate, currentCount, maxCount, remaining, isUnlimited } = useResourceLimit('events', events.length);
 *
 * @param {'events'|'campaigns'|'programs'} resourceType — which resource to check
 * @param {number} currentCount — how many the nonprofit currently has
 * @returns {object} Limit metadata
 */
export const useResourceLimit = (resourceType, currentCount = 0) => {
  const { tierLimits, isDemoMode } = useWorkspace();

  return useMemo(() => {
    // Demo mode: unlimited everything
    if (isDemoMode) {
      return {
        canCreate: true,
        currentCount,
        maxCount: Infinity,
        remaining: Infinity,
        isUnlimited: true,
        isAtLimit: false,
        previewOnly: false,
      };
    }

    const limits = tierLimits?.[resourceType];
    if (!limits) {
      // Unknown resource type — default to blocking
      return {
        canCreate: false,
        currentCount,
        maxCount: 0,
        remaining: 0,
        isUnlimited: false,
        isAtLimit: true,
        previewOnly: false,
      };
    }

    const max = limits.max ?? 0;
    const isUnlimited = max === Infinity;
    const remaining = isUnlimited ? Infinity : Math.max(0, max - currentCount);
    const isAtLimit = !isUnlimited && currentCount >= max;
    const canCreate = limits.canCreate && !isAtLimit;

    return {
      canCreate,
      currentCount,
      maxCount: max,
      remaining,
      isUnlimited,
      isAtLimit,
      previewOnly: limits.previewOnly || false,
    };
  }, [resourceType, currentCount, tierLimits, isDemoMode]);
};
