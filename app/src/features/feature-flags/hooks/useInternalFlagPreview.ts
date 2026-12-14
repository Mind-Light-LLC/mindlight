import { useCallback, useState } from 'react';
import {
  EMPTY_INTERNAL_PREVIEW_OVERRIDES,
  clearInternalPreviewOverrides,
  isInternalMindlightEmail,
  readInternalPreviewOverrides,
  setInternalPreviewOverride,
  type InternalPreviewOverrides,
} from '../internalPreview';

export interface InternalFlagPreviewState {
  isInternalMindlightUser: boolean;
  internalPreviewOverrides: InternalPreviewOverrides;
  setInternalFlagPreview: (flagKey: string, enabled: boolean | null) => void;
  clearInternalFlagPreviews: () => void;
}

/**
 * React hook managing browser-session dark-flag preview overrides for verified
 * `@mindlight.studio` teammates. Non-internal sessions receive empty overrides
 * and no-op mutators.
 */
export function useInternalFlagPreview(
  userEmail: string | null | undefined,
): InternalFlagPreviewState {
  const isInternalMindlightUser = isInternalMindlightEmail(userEmail);
  const [overrides, setOverrides] = useState<InternalPreviewOverrides>(() =>
    readInternalPreviewOverrides(),
  );

  const setInternalFlagPreview = useCallback(
    (flagKey: string, enabled: boolean | null) => {
      if (!isInternalMindlightUser) return;
      setOverrides(setInternalPreviewOverride(flagKey, enabled));
    },
    [isInternalMindlightUser],
  );

  const clearInternalFlagPreviews = useCallback(() => {
    if (!isInternalMindlightUser) return;
    setOverrides(clearInternalPreviewOverrides());
  }, [isInternalMindlightUser]);

  return {
    isInternalMindlightUser,
    internalPreviewOverrides: isInternalMindlightUser
      ? overrides
      : EMPTY_INTERNAL_PREVIEW_OVERRIDES,
    setInternalFlagPreview,
    clearInternalFlagPreviews,
  };
}
