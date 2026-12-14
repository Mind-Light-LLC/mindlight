import { useCallback } from 'react';
import { setupStepKeyForConnector, workspaceSetupApi } from '@api';
import {
  usePhilOnboardingProgress,
  type PhilConnectorTransition,
} from './hooks/usePhilOnboardingProgress';

/**
 * Watches connector status while the workspace is open and closes the matching
 * setup rung the moment a provider actually reports connected.
 *
 * This is the ONLY thing that legitimately marks a credential rung `done`.
 * `useSetupStepAction` marks it `active` on click and stops there, because a
 * click is an intention: the browser left for a consent screen and may never
 * come back. Marking it done there would be the same class of lie as a success
 * toast over a rejected write. The connector reporting in is the fact, and this
 * mount is where that fact lands.
 *
 * Renders nothing and never blocks a turn. `becameConnected` is already a
 * one-shot edge in the hook (connected -> syncing does not re-fire), so a rung
 * closes once per real connection rather than on every poll.
 */
export function PhilSetupLadderProgressMount({
  nonprofitId,
  enabled = true,
}: {
  nonprofitId: string | null | undefined;
  /** Pause polling when the workspace is not showing Phil. Default true. */
  enabled?: boolean;
}) {
  const handleTransition = useCallback(
    (transition: PhilConnectorTransition) => {
      if (!transition.becameConnected || !nonprofitId) return;
      const stepKey = setupStepKeyForConnector(transition.provider);
      // A connector with no rung has simply not finished a setup step. Writing
      // nothing is the correct outcome, not a missed case.
      if (!stepKey) return;
      void (async () => {
        // `@api` NEVER throws, so a bare await here would report success on a
        // rejected write. Destructure the error and say so out loud.
        const { error } = await workspaceSetupApi.setStepStatus({
          nonprofitId,
          stepKey,
          status: 'done',
          detail: { closed_by: 'connector_status', provider: transition.provider },
        });
        if (error) {
          console.warn(
            `[PhilSetupLadderProgressMount] could not close ${stepKey} for ${transition.provider}:`,
            error.message,
          );
        }
      })();
    },
    [nonprofitId],
  );

  usePhilOnboardingProgress(nonprofitId, { enabled, onTransition: handleTransition });

  return null;
}

export default PhilSetupLadderProgressMount;
