import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { captureError } from '@lib/monitoring';
import { getMonitoringRelease } from '@lib/monitoringFailedCalls';
import { hasFlagItHost, openFlagIt } from '@features/flags';
import {
  claimAutomaticChunkReload,
  isChunkLoadError,
  reloadApplication,
} from '@lib/chunkLoadRecovery';

type ViewErrorBoundaryProps = {
  children?: React.ReactNode;
  viewName?: string;
  onRetry?: () => void;
  minimal?: boolean;
};

type ViewErrorBoundaryState = {
  hasError: boolean;
  error: Error | null;
  eventId: string | null;
};

class ViewErrorBoundary extends React.Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  constructor(props: ViewErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, eventId: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ViewErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (claimAutomaticChunkReload(error)) {
      reloadApplication();
      return;
    }

    let eventId: string | null = null;
    try {
      eventId = captureError(error, {
        ...errorInfo,
        viewName: this.props.viewName || 'Unknown View',
      });
    } catch {
      /* monitoring not available */
    }
    this.setState({ eventId });

    console.error(
      `[ViewErrorBoundary] ${this.props.viewName || 'View'} crashed:`,
      error,
      errorInfo,
    );
  }

  handleRetry = () => {
    if (isChunkLoadError(this.state.error)) {
      reloadApplication();
      return;
    }
    if (this.props.onRetry) {
      this.props.onRetry();
    }
    this.setState({ hasError: false, error: null, eventId: null });
  };

  /** The second door into Flag it (FLAG_IT_PROGRAM.md, frame B): the sheet opens with the
   * Sentry event id and the error already attached; the sheet scrubs and trims the line. */
  handleFlag = () => {
    openFlagIt({
      source: 'error_card',
      evidence: { sentry_event_id: this.state.eventId, error: this.state.error?.message ?? null },
    });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { viewName = 'This section', minimal } = this.props;
    const { eventId } = this.state;
    const needsReload = isChunkLoadError(this.state.error);
    // The door draws only where the sheet can open (the workspace chrome mounts
    // the host; the public pages do not), so it never dispatches to nobody.
    const flagDoor = hasFlagItHost();
    const reference = eventId
      ? `Reference ${eventId}. Version ${getMonitoringRelease()}`
      : `No error reference available. Version ${getMonitoringRelease()}`;

    // Compact inline error for smaller regions (sidebar panels, widgets)
    if (minimal) {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1rem',
            background: 'rgba(239, 68, 68, 0.06)',
            border: '1px solid rgba(239, 68, 68, 0.15)',
            borderRadius: '10px',
            fontSize: '0.78rem',
            color: '#888',
          }}
        >
          <AlertTriangle size={14} color="#ef4444" />
          <span>{needsReload ? 'Page files could not load. ' : 'Failed to load. '}</span>
          <button
            onClick={this.handleRetry}
            title={reference}
            style={{
              background: 'none',
              border: 'none',
              color: '#D4AF37',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: '0.78rem',
              padding: 0,
            }}
          >
            {needsReload ? 'Reload page' : 'Retry'}
          </button>
        </div>
      );
    }

    // Full error card for major views
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '4rem 2rem',
          minHeight: '400px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1.5rem',
          }}
        >
          <AlertTriangle size={28} color="#ef4444" />
        </div>

        <h3
          style={{
            fontSize: '1.2rem',
            fontWeight: '800',
            color: '#1a1a1a',
            margin: '0 0 0.5rem',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          {viewName} {needsReload ? 'could not load' : 'encountered an issue'}
        </h3>

        <p
          style={{
            fontSize: '0.85rem',
            color: '#888',
            maxWidth: '400px',
            lineHeight: '1.6',
            margin: '0 0 1.5rem',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          {needsReload
            ? 'The application files could not load. Reload this page to try the current version.'
            : 'Something went wrong while rendering this section. Try again.'}
          {flagDoor ? ' If it happens again, flag it and the error comes attached.' : ''}
        </p>

        <div
          style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.75rem' }}
        >
          <button
            onClick={this.handleRetry}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.5rem',
              background: 'linear-gradient(135deg, #D4AF37, #B8860B)',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '0.85rem',
              fontWeight: '700',
              fontFamily: '"Manrope", sans-serif',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 4px 15px rgba(212, 175, 55, 0.3)',
            }}
            onMouseOver={(e) => (e.currentTarget.style.transform = 'translateY(-1px)')}
            onMouseOut={(e) => (e.currentTarget.style.transform = 'translateY(0)')}
          >
            <RefreshCw size={16} />
            {needsReload ? 'Reload page' : 'Try Again'}
          </button>
          {flagDoor ? (
            <button
              type="button"
              onClick={this.handleFlag}
              style={{
                padding: '0.75rem 1.25rem',
                background: 'transparent',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                border: '1px solid var(--ml-color-border-strong, rgba(0, 0, 0, 0.14))',
                borderRadius: '12px',
                fontSize: '0.85rem',
                fontWeight: '700',
                fontFamily: '"Manrope", sans-serif',
                cursor: 'pointer',
              }}
            >
              Flag it
            </button>
          ) : null}
        </div>

        <p
          style={{
            fontSize: '0.72rem',
            color: '#aaa',
            margin: '1rem 0 0',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          {reference}
        </p>

        {/* Dev-only error details */}
        {import.meta.env.DEV && this.state.error && (
          <details
            style={{
              marginTop: '2rem',
              textAlign: 'left',
              width: '100%',
              maxWidth: '600px',
              background: 'rgba(0,0,0,0.02)',
              padding: '1rem',
              borderRadius: '12px',
              border: '1px solid rgba(0,0,0,0.06)',
              fontSize: '0.75rem',
            }}
          >
            <summary
              style={{
                cursor: 'pointer',
                color: '#D4AF37',
                fontWeight: '600',
                fontFamily: '"Manrope", sans-serif',
              }}
            >
              Developer Details
            </summary>
            <pre
              style={{
                marginTop: '0.75rem',
                fontSize: '0.72rem',
                color: '#ef4444',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
                fontFamily: '"Manrope", sans-serif',
              }}
            >
              {this.state.error.toString()}
              {'\n\n'}
              {this.state.error.stack}
            </pre>
          </details>
        )}
      </div>
    );
  }
}

export default ViewErrorBoundary;
