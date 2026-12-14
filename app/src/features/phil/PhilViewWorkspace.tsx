import { PhilHeader } from './components/PhilHeader';
import { PhilWorkspaceDraftsPanel } from './components/PhilWorkspaceDraftsPanel';
import { PhilMainWorkspace } from './PhilWorkspaceBody';
import type { PhilAccountSensor, PhilWorkspaceShellProps } from './philWorkspaceShellTypes';
import {
  usePhilIsQueueProcessing,
  usePhilIsTyping,
  usePhilMessages,
} from './contexts/PhilStateContext';

export type { PhilWorkspaceShellProps } from './philWorkspaceShellTypes';

function PhilHeaderBridge({
  nonprofit,
  sensor,
  onOpenWorkspaceToolsMenu,
  onUndoLastTurn,
  activeConversationId,
  isReadOnlySharedThread,
}: {
  nonprofit: PhilWorkspaceShellProps['nonprofit'];
  sensor: PhilAccountSensor;
  onOpenWorkspaceToolsMenu: () => void;
  onUndoLastTurn: () => void;
  activeConversationId: string | null;
  isReadOnlySharedThread: boolean;
}) {
  const messages = usePhilMessages();
  const isTyping = usePhilIsTyping();
  const isQueueProcessing = usePhilIsQueueProcessing();
  const canUndoLastTurn = Boolean(activeConversationId) && messages.some((m) => m.role === 'user');

  return (
    <PhilHeader
      nonprofit={nonprofit}
      sensor={isReadOnlySharedThread ? undefined : sensor}
      onOpenWorkspaceToolsMenu={onOpenWorkspaceToolsMenu}
      onUndoLastTurn={onUndoLastTurn}
      canUndoLastTurn={
        canUndoLastTurn && !isQueueProcessing && !isTyping && !isReadOnlySharedThread
      }
      readOnlyBanner={
        isReadOnlySharedThread
          ? 'This chat was shared with your organization as read-only. Start a new thread to work with Phil.'
          : null
      }
    />
  );
}

export function PhilWorkspaceShell(props: PhilWorkspaceShellProps) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        /* Plain neutral ground (2026-11-16): the tab-accent wash tinted Phil
           tan on every gold tab. */
        background: 'var(--ml-color-bg-app)',
      }}
    >
      {!props.suppressSurfaceHeaderChrome ? (
        <PhilHeaderBridge
          nonprofit={props.nonprofit}
          sensor={props.sensor}
          onOpenWorkspaceToolsMenu={props.onOpenWorkspaceToolsMenu}
          onUndoLastTurn={props.handleUndoLastTurn}
          activeConversationId={props.activeConversationId}
          isReadOnlySharedThread={props.isReadOnlySharedThread}
        />
      ) : null}
      <div
        style={{
          flex: 1,
          display: 'flex',
          minHeight: 0,
          minWidth: 0,
          position: 'relative',
        }}
      >
        <PhilMainWorkspace {...props} />
        <PhilWorkspaceDraftsPanel orgName={props.nonprofit?.name ?? null} />
      </div>
    </div>
  );
}
