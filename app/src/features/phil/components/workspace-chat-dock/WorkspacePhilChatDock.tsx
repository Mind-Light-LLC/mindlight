import { neutralGlass } from '@styles/accentGlass';
import React, { useCallback, useState } from 'react';
import { Brain, ChevronLeft, ChevronRight, FolderOpen, Plus } from 'lucide-react';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import { KnowledgeHub } from '@features/knowledge-hub';
import { FilesPanel } from '@features/files';
import { colors } from '@styles/tokens';
import { useWorkspaceAiModeRuntime } from '@lib/workspaceAiModeRuntime';
import PhilView from '../../PhilView';
import { PhilHostWorkspaceProvider } from '../../contexts/PhilHostWorkspaceContext';
import { accentForTab } from '../../shell/navigation';
import { hexToRgba } from '../../utils/hexToRgba';
import { ChatControlButton } from './ChatControlButton';
import {
  rootWorkspaceTabId,
  workspaceChatDockLabelForTab,
  workspaceTabEntityId,
} from './workspaceChatDockModel';

/**
 * The one Phil chat column, mirrored into workspace windows. Extracted from the
 * Home split view and reused by the dashboard shell on every work window, so
 * "the chat on Grants" and "the chat on Home" are the SAME live thread — state
 * lives in the hoisted `PhilStateProvider` / `PhilConversationsProvider`, and
 * only one window subtree mounts at a time, so nothing forks.
 *
 * Chrome is tinted with the hosting window's nav accent (`accentForTab`): the
 * top bar, window chip, control hovers, and the scoped accent variable the
 * chat surface reads. Phil's own brand mark stays gold — the ACCENT says
 * "where you are", the gold says "who is working".
 */

export interface WorkspacePhilChatDockProps {
  nonprofit: { id: string; name?: string | null };
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  /** Active dashboard tab id (may carry suffixes like `grants:<id>`). */
  tabId: string;
  /** Expanded column width; Home passes its resizable split width. */
  width: number | string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Knowledge Hub navigation hand-off (same contract HomeView used). */
  setActiveTab: (tabId: string) => void;
}

export function WorkspacePhilChatDock({
  nonprofit,
  user,
  tabId,
  width,
  collapsed,
  onCollapsedChange,
  setActiveTab,
}: WorkspacePhilChatDockProps) {
  const accent = accentForTab(rootWorkspaceTabId(tabId));
  const aiMode = useWorkspaceAiModeRuntime(nonprofit.id);
  const label = aiMode.customProviderLabel
    ? `${workspaceChatDockLabelForTab(tabId)} · ${aiMode.customProviderLabel}`
    : workspaceChatDockLabelForTab(tabId);
  const [filesOpen, setFilesOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const { setActiveConversationId } = usePhilConversations();

  const handleNewConversation = useCallback(() => {
    setActiveConversationId(null);
  }, [setActiveConversationId]);

  if (aiMode.hideInAppChat) {
    return null;
  }

  if (collapsed) {
    return (
      <div
        style={{
          width: '56px',
          height: '100%',
          background: String(neutralGlass().background),
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '1.25rem 0',
          borderLeft: '1px solid rgba(15, 23, 42, 0.08)',
          borderTop: `3px solid ${accent}`,
          flexShrink: 0,
        }}
      >
        <button
          onClick={() => onCollapsedChange(false)}
          title="Expand Phil Chat"
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: hexToRgba(accent, 0.14),
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 900,
            color: accent,
            fontSize: '0.9rem',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)',
          }}
        >
          P
        </button>
        <button
          onClick={() => onCollapsedChange(false)}
          title="Expand Phil Chat panel"
          style={{
            background: 'transparent',
            border: 'none',
            color: colors.textMuted,
            cursor: 'pointer',
            padding: '0.5rem',
          }}
        >
          <ChevronLeft size={20} />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="workspace-phil-chat-dock"
      style={
        {
          width: typeof width === 'number' ? `${width}px` : width,
          height: '100%',
          background: String(neutralGlass().background),
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          flexShrink: 0,
          position: 'relative',
          borderTop: `3px solid ${accent}`,
          // Scoped accent: chat internals that read the accent variable follow
          // the hosting window; Phil's hardcoded gold identity stays gold.
          '--ml-color-accent-gold': accent,
        } as React.CSSProperties
      }
    >
      {/* Dock header: window chip + autonomy on the left, chat controls on the
          right. A real (wrapping) row rather than floating overlays so the two
          clusters never collide at the shell's narrower dock width. */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          padding: '0.85rem 1.25rem 0.25rem',
          zIndex: 30,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <span
            data-testid="workspace-chat-dock-window-chip"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              height: '32px',
              padding: '0 0.65rem',
              borderRadius: '999px',
              background: String(neutralGlass().background),
              border: `1px solid ${hexToRgba(accent, 0.35)}`,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
              fontSize: '0.66rem',
              fontWeight: 800,
              letterSpacing: '0.5px',
              textTransform: 'uppercase',
              color: accent,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '999px',
                background: accent,
                flexShrink: 0,
              }}
            />
            {label}
          </span>
        </div>

        {/* Chat controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginLeft: 'auto',
          }}
        >
          <ChatControlButton
            title="Organizational knowledge"
            onClick={() => setMemoryOpen(true)}
            accentHex={accent}
          >
            <Brain size={16} />
          </ChatControlButton>
          <ChatControlButton
            title="Workspace files"
            onClick={() => setFilesOpen(true)}
            accentHex={accent}
          >
            <FolderOpen size={16} />
          </ChatControlButton>
          <ChatControlButton
            title="New conversation"
            onClick={handleNewConversation}
            accentHex={accent}
          >
            <Plus size={16} />
          </ChatControlButton>
          <ChatControlButton
            title="Collapse Chat"
            onClick={() => onCollapsedChange(true)}
            accentHex={accent}
          >
            <ChevronRight size={16} />
          </ChatControlButton>
        </div>
      </div>

      {/* Phil View Content — the live shared thread. The provider carries the
          hosting window's mode key to the send path, so each turn tells the
          Edge which window it was sent from (pageContext). Capability cards
          match the hosting window, and the autonomy control docks onto the
          composer (founder direction 2026-07-13: governance next to the act
          of sending, not in the chrome). */}
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <PhilHostWorkspaceProvider
          modeKey={rootWorkspaceTabId(tabId) || null}
          entityId={workspaceTabEntityId(tabId)}
          surfaceId={tabId || null}
        >
          {/*
            Composer-local autonomy is gone on purpose. The workspace leash lives
            in Settings, Team (PhilAutonomyPanel). Server code
            reads `nonprofits.team_settings.phil_autonomy` on approve and on the
            model-write Edge path. Do not restore a per-tab selector.
          */}
          <PhilView
            nonprofit={nonprofit}
            user={user}
            suppressSurfaceHeaderChrome={true}
            surfaceAccentHex={accent}
          />
        </PhilHostWorkspaceProvider>
      </div>

      <FilesPanel nonprofit={nonprofit} open={filesOpen} onClose={() => setFilesOpen(false)} />
      <KnowledgeHub
        isOpen={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        nonprofitId={nonprofit.id}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}
