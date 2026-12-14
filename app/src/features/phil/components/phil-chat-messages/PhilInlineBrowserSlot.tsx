import React from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { PhilInlineBrowserCard } from '../PhilInlineBrowserCard';
import { PhilDeliverableActionPills } from '../PhilDeliverableActionPills';
import type {
  BrowserSessionActionHandler,
  LiveBrowserSessionView,
  PhilBrowserDeliverableAction,
} from '../philInlineBrowserTypes';

export interface PhilInlineBrowserSlotProps {
  browserSession?: LiveBrowserSessionView | null;
  browserDeliverables?: PhilBrowserDeliverableAction[] | null;
  inlineBrowserEnabled?: boolean;
  showDeliverables?: boolean;
  onBrowserSessionAction?: BrowserSessionActionHandler;
  onTriggerBrowserDeliverable?: (action: PhilBrowserDeliverableAction) => void | Promise<void>;
}

/**
 * Dark-flagged slot inside PhilAssistantMessageBody for the inline live browser
 * frame and 1-click deliverable action pills (D-2026-10-06a).
 */
export const PhilInlineBrowserSlot = ({
  browserSession,
  browserDeliverables,
  inlineBrowserEnabled,
  showDeliverables = true,
  onBrowserSessionAction,
  onTriggerBrowserDeliverable,
}: PhilInlineBrowserSlotProps) => {
  const workspace = useWorkspace();
  const enabled = inlineBrowserEnabled ?? Boolean(workspace.philInlineBrowserEnabled);
  if (!enabled) return null;

  const hasDeliverables =
    showDeliverables && Array.isArray(browserDeliverables) && browserDeliverables.length > 0;
  if (!browserSession && !hasDeliverables) return null;

  return (
    <>
      {browserSession ? (
        <PhilInlineBrowserCard session={browserSession} onSessionAction={onBrowserSessionAction} />
      ) : null}
      {hasDeliverables && browserDeliverables ? (
        <PhilDeliverableActionPills
          actions={browserDeliverables}
          onTrigger={onTriggerBrowserDeliverable}
        />
      ) : null}
    </>
  );
};
