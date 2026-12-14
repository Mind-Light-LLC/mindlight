import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deriveOperatingFinancePosture,
  readOperatingFinanceOptIn,
  writeOperatingFinanceOptIn,
  type OperatingFinancePosture,
} from '../utils/operatingFinanceModel';

export type UseOperatingFinanceArgs = {
  nonprofitId: string | null | undefined;
  plaidConnected?: boolean | null;
  quickbooksConnected?: boolean | null;
};

export type UseOperatingFinanceResult = OperatingFinancePosture & {
  setOptedIn: (next: boolean) => void;
  toggleOptedIn: () => void;
};

/**
 * Connector-gated opt-in for Operating Finance (attribution OS + AP tracking).
 * Preference is local to the browser per nonprofit; connectors must stay live.
 */
export function useOperatingFinance({
  nonprofitId,
  plaidConnected,
  quickbooksConnected,
}: UseOperatingFinanceArgs): UseOperatingFinanceResult {
  const [optedIn, setOptedInState] = useState(false);

  useEffect(() => {
    setOptedInState(readOperatingFinanceOptIn(nonprofitId));
  }, [nonprofitId]);

  const setOptedIn = useCallback(
    (next: boolean) => {
      writeOperatingFinanceOptIn(nonprofitId, next);
      setOptedInState(next);
    },
    [nonprofitId],
  );

  const toggleOptedIn = useCallback(() => {
    setOptedIn(!optedIn);
  }, [optedIn, setOptedIn]);

  const posture = useMemo(
    () =>
      deriveOperatingFinancePosture({
        plaidConnected,
        quickbooksConnected,
        optedIn,
      }),
    [plaidConnected, quickbooksConnected, optedIn],
  );

  return {
    ...posture,
    setOptedIn,
    toggleOptedIn,
  };
}
