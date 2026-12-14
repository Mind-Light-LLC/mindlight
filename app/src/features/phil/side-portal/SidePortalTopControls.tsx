/**
 * Compact top-right Refresh + Side Portal controls.
 * Portals into `.v8Tools` on V8 card pages or `team-chat-header-actions` on
 * Team Chat, absorbs and hides the passive header freshness pill into the
 * Refresh tooltip, and falls back to an inline subtle top-right bar otherwise.
 * No em dashes.
 */
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QueryClientContext } from '@tanstack/react-query';
import { PanelRight, RefreshCw } from 'lucide-react';
import * as workspaceDataModule from '@contexts/WorkspaceDataContext';

export interface SidePortalTopControlsProps {
  activeTab: string;
  open: boolean;
  artifactCount: number;
  onToggleOpen: () => void;
}

const FALLBACK_BAR_STYLE: React.CSSProperties = {
  position: 'absolute',
  top: 14,
  right: 20,
  zIndex: 31,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
};

const HIT_AREA_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: -5,
  borderRadius: 999,
};

const COUNT_BADGE_STYLE: React.CSSProperties = {
  position: 'absolute',
  top: -4,
  right: -4,
  minWidth: 16,
  height: 16,
  padding: '0 4px',
  borderRadius: 999,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontSize: 10,
  fontWeight: 800,
  lineHeight: 1,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
};

function controlButtonStyle(active: boolean, focused: boolean): React.CSSProperties {
  return {
    position: 'relative',
    width: 34,
    height: 34,
    flex: '0 0 34px',
    padding: 0,
    borderRadius: 999,
    border: active
      ? '1px solid var(--ml-color-border-strong)'
      : '1px solid var(--ml-color-border-subtle)',
    background: active ? 'var(--ml-color-bg-elevated)' : 'var(--ml-color-bg-surface)',
    color: active ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    fontFamily: '"Manrope", sans-serif',
    outline: focused
      ? '2px solid var(--ml-workspace-accent, var(--ml-color-text-primary))'
      : undefined,
    outlineOffset: focused ? 2 : undefined,
    transition: 'color 0.18s ease, background-color 0.18s ease, border-color 0.18s ease',
  };
}

function useOptionalWorkspaceData(): workspaceDataModule.WorkspaceData | null {
  const readContext = workspaceDataModule.useWorkspaceData;
  try {
    return readContext();
  } catch {
    return null;
  }
}

function resolvePortalContainer(isTeamChat: boolean): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (isTeamChat) {
    const teamChatActions = document.body.querySelector<HTMLElement>(
      '[data-testid="team-chat-header-actions"]',
    );
    if (teamChatActions) return teamChatActions;
  }
  return document.body.querySelector<HTMLElement>('[data-page] > header > div:last-child');
}

function resolveFreshnessElement(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  const el = document.body.querySelector<HTMLElement>(
    '[data-page] > header > div:last-child > span:first-child',
  );
  if (!el) return null;
  const hasIndicatorDot = Array.from(el.children).some(
    (child) => child.tagName === 'I' && child.getAttribute('aria-hidden') === 'true',
  );
  return hasIndicatorDot ? el : null;
}

export function SidePortalTopControls({
  activeTab,
  open,
  artifactCount,
  onToggleOpen,
}: SidePortalTopControlsProps) {
  const workspaceData = useOptionalWorkspaceData();
  const queryClient = useContext(QueryClientContext) ?? null;
  const isTeamChat = activeTab.startsWith('team-chat');
  const hiddenFreshnessRef = useRef<HTMLElement | null>(null);

  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(() =>
    resolvePortalContainer(isTeamChat),
  );
  const [freshnessText, setFreshnessText] = useState<string>(
    () => resolveFreshnessElement()?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
  );
  const [hoveredKey, setHoveredKey] = useState<'refresh' | 'portal' | null>(null);
  const [focusedKey, setFocusedKey] = useState<'refresh' | 'portal' | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return undefined;
    const restoreHiddenFreshness = (except: HTMLElement | null) => {
      const prev = hiddenFreshnessRef.current;
      if (prev && prev !== except) {
        prev.style.removeProperty('display');
        hiddenFreshnessRef.current = null;
      }
    };
    const sync = () => {
      const nextTarget = resolvePortalContainer(isTeamChat);
      setPortalTarget((prev) => (prev === nextTarget ? prev : nextTarget));
      const freshEl = isTeamChat ? null : resolveFreshnessElement();
      restoreHiddenFreshness(freshEl);
      if (freshEl) {
        if (freshEl.style.display !== 'none') freshEl.style.display = 'none';
        hiddenFreshnessRef.current = freshEl;
      }
      const nextFresh = freshEl?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      setFreshnessText((prev) => (prev === nextFresh ? prev : nextFresh));
      const tabRefreshBtn = nextTarget?.querySelector<HTMLElement>(
        '[data-testid="tab-refresh-btn"]',
      );
      if (tabRefreshBtn) {
        tabRefreshBtn.title = nextFresh ? `${nextFresh} · Refresh tab` : 'Refresh tab';
      }
    };
    sync();
    if (typeof MutationObserver === 'undefined') {
      return () => restoreHiddenFreshness(null);
    }
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
      restoreHiddenFreshness(null);
    };
  }, [activeTab, isTeamChat]);

  const handleRefresh = useCallback(() => {
    workspaceData?.refresh?.();
    void queryClient?.invalidateQueries();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ml-request-tab-refresh'));
    }
  }, [queryClient, workspaceData]);

  const refreshLabel = freshnessText ? `${freshnessText} · Refresh workspace` : 'Refresh workspace';

  const buttons = (
    <>
      {isTeamChat ? (
        <button
          type="button"
          data-testid="workspace-top-refresh"
          style={controlButtonStyle(hoveredKey === 'refresh', focusedKey === 'refresh')}
          onClick={handleRefresh}
          onMouseEnter={() => setHoveredKey('refresh')}
          onMouseLeave={() => setHoveredKey((curr) => (curr === 'refresh' ? null : curr))}
          onFocus={() => setFocusedKey('refresh')}
          onBlur={() => setFocusedKey((curr) => (curr === 'refresh' ? null : curr))}
          aria-label={refreshLabel}
          title={refreshLabel}
        >
          <span aria-hidden="true" style={HIT_AREA_STYLE} />
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      ) : null}
      {!isTeamChat ? (
        <button
          type="button"
          data-testid="side-portal-opener"
          style={controlButtonStyle(open || hoveredKey === 'portal', focusedKey === 'portal')}
          onClick={onToggleOpen}
          onMouseEnter={() => setHoveredKey('portal')}
          onMouseLeave={() => setHoveredKey((curr) => (curr === 'portal' ? null : curr))}
          onFocus={() => setFocusedKey('portal')}
          onBlur={() => setFocusedKey((curr) => (curr === 'portal' ? null : curr))}
          aria-expanded={open}
          aria-label={open ? 'Close Side Portal' : 'Open Side Portal'}
          title="Side Portal (Cmd+.)"
        >
          <span aria-hidden="true" style={HIT_AREA_STYLE} />
          <PanelRight size={15} aria-hidden="true" />
          {artifactCount > 0 ? <span style={COUNT_BADGE_STYLE}>{artifactCount}</span> : null}
        </button>
      ) : null}
    </>
  );

  const connectedTarget = portalTarget?.isConnected ? portalTarget : null;
  if (connectedTarget) {
    return createPortal(buttons, connectedTarget);
  }

  return (
    <div style={FALLBACK_BAR_STYLE} data-testid="workspace-top-controls-bar">
      {buttons}
    </div>
  );
}
