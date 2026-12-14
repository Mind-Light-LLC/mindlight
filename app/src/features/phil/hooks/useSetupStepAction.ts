import { useCallback } from 'react';
import { integrationsApi, workspaceSetupApi } from '@api';
import { dashboardPathFor } from '@lib/dashboardPathFor';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import type { PhilSetupStepBlock } from '@/types/philEnvelope';

function hasAsciiControl(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

function safeAuthorizeUrl(value: unknown): string | undefined {
  const external = safeExternalHref(value);
  if (external) return external;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (/^\/(?![/\\])/.test(trimmed) && !hasAsciiControl(trimmed)) {
    return trimmed;
  }
  return undefined;
}

/**
 * Host handler for the setup credential card's three affordances.
 *
 * Deliberate semantics, one per action:
 *
 * - **primary** launches the provider's authorize hop and marks the rung
 *   `active`, NOT `done`. The step is only done when the connector reports a
 *   real connection, which happens on the callback and not here. Marking it done
 *   on click would be the same class of lie as a success toast over a rejected
 *   write.
 * - **delegate** parks the rung as `waiting` with no email yet. The address is
 *   collected conversationally on the next turn rather than in a modal, which is
 *   the whole point of setup living in the thread. Parking it first means that
 *   even if the person wanders off mid-sentence, Phil will not re-ask them for a
 *   login they already said they do not hold.
 * - **defer** writes NOTHING. "Not now" costs nothing and loses nothing: the rung
 *   stays `pending`, and the one-ask-per-session rule already guarantees it will
 *   not come back today. Recording a deferral would only create a state that
 *   later has to be un-recorded.
 *
 * Errors are swallowed to a boolean rather than thrown. `@api` never throws, so
 * a bare await would report success on a rejected write; the caller gets an
 * honest false and the card stays put.
 */
export interface UseSetupStepActionOptions {
  nonprofitId?: string | null;
  /** Where the provider should return to after authorizing. Defaults to the workspace. */
  returnUrl?: string;
}

export type SetupStepAction = 'primary' | 'delegate' | 'defer';

export function useSetupStepAction({ nonprofitId, returnUrl }: UseSetupStepActionOptions) {
  return useCallback(
    async (action: SetupStepAction, block: PhilSetupStepBlock): Promise<boolean> => {
      if (!nonprofitId) return false;

      if (action === 'defer') {
        // Nothing to write. See the note above: deferring is free by design.
        return true;
      }

      if (action === 'delegate') {
        const { error } = await workspaceSetupApi.setStepStatus({
          nonprofitId,
          stepKey: block.stepKey,
          status: 'waiting',
        });
        return !error;
      }

      // primary: launch the authorize hop, then mark the rung in flight.
      if (!block.provider) return false;

      // Open the tab inside the click gesture so the browser does not block it,
      // sever window.opener immediately, and navigate only to a validated target.
      const tab = window.open('about:blank', '_blank');
      if (tab) tab.opener = null;
      try {
        const res = await integrationsApi.connectProvider({
          provider: block.provider,
          nonprofitId,
          returnUrl: returnUrl ?? dashboardPathFor(nonprofitId),
        });
        if (res?.error) throw new Error(String(res.error));
        const url = safeAuthorizeUrl(res?.data?.url || res?.data?.authUrl);
        if (!url) throw new Error('No safe authorize URL');
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else {
          window.location.href = url;
        }
      } catch {
        // Most likely the provider's OAuth app is not registered. Close the blank
        // tab rather than leaving the user staring at about:blank, and leave the
        // rung pending so it can be raised again.
        if (tab) tab.close();
        return false;
      }

      const { error } = await workspaceSetupApi.setStepStatus({
        nonprofitId,
        stepKey: block.stepKey,
        status: 'active',
      });
      return !error;
    },
    [nonprofitId, returnUrl],
  );
}
