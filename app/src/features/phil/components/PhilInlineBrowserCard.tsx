import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { ink, line, semantic, surface } from '@styles/palette';
import {
  formatBrowserSessionError,
  formatDisplayUrl,
  type BrowserSessionAction,
  type BrowserSessionActionHandler,
  type LiveBrowserSessionView,
} from './philInlineBrowserTypes';

export interface PhilInlineBrowserCardProps {
  session: LiveBrowserSessionView;
  onSessionAction?: BrowserSessionActionHandler;
  onSessionChange?: (session: LiveBrowserSessionView) => void;
}

const COMPACT_HEIGHT = 320;
const EXPANDED_HEIGHT = 540;

/**
 * Grok-simple inline live browser frame inside a Phil chat turn.
 * Minimal top bar (domain/URL on left, subtle expand toggle + Take control/Done on right)
 * above a clean live viewport container with loading and error fallbacks.
 */
export const PhilInlineBrowserCard = ({
  session: initialSession,
  onSessionAction,
  onSessionChange,
}: PhilInlineBrowserCardProps) => {
  const [session, setSession] = useState<LiveBrowserSessionView>(initialSession);
  const [expanded, setExpanded] = useState(false);
  const [pendingAction, setPendingAction] = useState<BrowserSessionAction | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [iframeLoadedUrl, setIframeLoadedUrl] = useState<string | null>(null);
  const [iframeErrorUrl, setIframeErrorUrl] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setSession(initialSession);
  }, [initialSession]);

  const isHumanControl = session.control_state === 'human_control';
  const isHandingBack = session.control_state === 'handing_back';
  const isEnded = session.lifecycle === 'closed' || session.lifecycle === 'hibernated';
  const isBusy = pendingAction !== null || isHandingBack;

  const displayUrl = formatDisplayUrl(session.current_url, session.portal_domain);
  const liveViewUrl = session.live_view_url;
  const hasIframeError = Boolean(liveViewUrl && iframeErrorUrl === liveViewUrl);
  const isIframeLoading = Boolean(
    !isEnded && liveViewUrl && !hasIframeError && iframeLoadedUrl !== liveViewUrl,
  );

  useEffect(() => {
    const node = iframeRef.current;
    if (!node || !liveViewUrl) return undefined;
    const handleFrameError = () => setIframeErrorUrl(liveViewUrl);
    node.addEventListener('error', handleFrameError);
    return () => {
      node.removeEventListener('error', handleFrameError);
    };
  }, [liveViewUrl, hasIframeError, isEnded]);

  const canPressControlButton =
    !isEnded &&
    !isBusy &&
    (isHumanControl ? session.can_release_control : session.can_take_control);

  const runSessionAction = async (action: BrowserSessionAction) => {
    if (!onSessionAction) {
      setErrorText('Could not update the live view. Try again.');
      return;
    }
    setPendingAction(action);
    setErrorText(null);
    try {
      const result = await onSessionAction({
        action,
        nonprofit_id: session.nonprofit_id,
        session_id: session.session_id,
      });
      if (!result.ok) {
        const errorCode = 'error' in result ? result.error : 'unknown';
        setErrorText(formatBrowserSessionError(errorCode));
        return;
      }
      setSession(result.session);
      onSessionChange?.(result.session);
    } catch {
      setErrorText('Could not update the live view. Try again.');
    } finally {
      setPendingAction(null);
    }
  };

  const handleControlClick = () => {
    if (!canPressControlButton) return;
    void runSessionAction(isHumanControl ? 'done' : 'take_control');
  };

  const controlButtonLabel = isBusy ? 'Working...' : isHumanControl ? 'Done' : 'Take control';
  const viewportHeight = expanded ? EXPANDED_HEIGHT : COMPACT_HEIGHT;
  const centeredFallbackStyle: React.CSSProperties = {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: ink[600],
    fontSize: '0.84rem',
    padding: '1rem',
    textAlign: 'center',
  };

  return (
    <section
      aria-label={`Live browser view for ${displayUrl}`}
      data-testid="phil-inline-browser-card"
      style={{
        marginTop: '0.75rem',
        borderRadius: '14px',
        border: `1px solid ${line.base}`,
        background: surface.raised,
        overflow: 'hidden',
        width: '100%',
      }}
    >
      <div
        data-testid="phil-inline-browser-topbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          padding: '0.5rem 0.75rem',
          borderBottom: `1px solid ${line.base}`,
          background: surface.canvas,
        }}
      >
        <span
          title={session.current_url || session.portal_domain}
          data-testid="phil-inline-browser-url"
          style={{
            fontSize: '0.8rem',
            fontWeight: 500,
            color: ink[700],
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            minWidth: 0,
            flex: 1,
          }}
        >
          {displayUrl}
        </span>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
          <button
            type="button"
            aria-label={expanded ? 'Collapse browser view' : 'Expand browser view'}
            aria-pressed={expanded}
            data-testid="phil-inline-browser-expand"
            onClick={() => setExpanded((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              border: '1px solid transparent',
              background: 'transparent',
              color: ink[600],
              cursor: 'pointer',
            }}
          >
            {expanded ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
          </button>

          {!isEnded ? (
            <button
              type="button"
              disabled={!canPressControlButton}
              data-testid="phil-inline-browser-control-btn"
              onClick={handleControlClick}
              style={{
                padding: '0.32rem 0.75rem',
                borderRadius: '999px',
                border: isHumanControl ? `1px solid ${ink[900]}` : `1px solid ${line.strong}`,
                background: isHumanControl ? ink[900] : surface.raised,
                color: isHumanControl ? surface.raised : ink[900],
                fontSize: '0.78rem',
                fontWeight: 500,
                lineHeight: 1.2,
                cursor: canPressControlButton ? 'pointer' : 'not-allowed',
                opacity: canPressControlButton ? 1 : 0.55,
              }}
            >
              {controlButtonLabel}
            </button>
          ) : null}
        </div>
      </div>

      {errorText ? (
        <div
          role="alert"
          data-testid="phil-inline-browser-error"
          style={{
            padding: '0.45rem 0.75rem',
            borderBottom: `1px solid ${line.faint}`,
            background: surface.sunk,
            color: semantic.dangerDeep,
            fontSize: '0.78rem',
          }}
        >
          {errorText}
        </div>
      ) : null}

      <div
        data-testid="phil-inline-browser-viewport"
        style={{
          position: 'relative',
          width: '100%',
          height: `${viewportHeight}px`,
          background: surface.sunk,
        }}
      >
        {isEnded ? (
          <div data-testid="phil-inline-browser-ended" style={centeredFallbackStyle}>
            Browser session ended.
          </div>
        ) : !liveViewUrl ? (
          <div data-testid="phil-inline-browser-loading" style={centeredFallbackStyle}>
            Opening page...
          </div>
        ) : hasIframeError ? (
          <div
            data-testid="phil-inline-browser-frame-error"
            style={{
              ...centeredFallbackStyle,
              flexDirection: 'column',
              gap: '0.5rem',
              color: ink[700],
            }}
          >
            <span>Could not load the live view.</span>
            {onSessionAction ? (
              <button
                type="button"
                onClick={() => {
                  setIframeErrorUrl(null);
                  void runSessionAction('get_session');
                }}
                style={{
                  padding: '0.3rem 0.7rem',
                  borderRadius: '999px',
                  border: `1px solid ${line.strong}`,
                  background: surface.raised,
                  color: ink[900],
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {isIframeLoading ? (
              <div
                data-testid="phil-inline-browser-loading"
                style={{
                  ...centeredFallbackStyle,
                  position: 'absolute',
                  inset: 0,
                  background: surface.sunk,
                  pointerEvents: 'none',
                }}
              >
                Opening page...
              </div>
            ) : null}
            <iframe
              ref={iframeRef}
              key={liveViewUrl}
              src={liveViewUrl}
              title={`Live view: ${displayUrl}`}
              data-testid="phil-inline-browser-iframe"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              allow="clipboard-read; clipboard-write"
              onLoad={() => setIframeLoadedUrl(liveViewUrl)}
              onError={() => setIframeErrorUrl(liveViewUrl)}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
                background: surface.raised,
              }}
            />
          </>
        )}
      </div>
    </section>
  );
};
