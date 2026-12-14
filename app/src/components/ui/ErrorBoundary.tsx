import React from 'react';
import { captureError } from '@lib/monitoring';
import { getMonitoringRelease } from '@lib/monitoringFailedCalls';
import {
  claimAutomaticChunkReload,
  isChunkLoadError,
  reloadApplication,
} from '@lib/chunkLoadRecovery';

// Error Boundary. The version line reads the build's Sentry release and the
// reference is the Sentry event id, so support can find the report from a
// screenshot instead of guessing which deploy the person was on.

interface ErrorBoundaryProps {
  children?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
  eventId: string | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, eventId: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (claimAutomaticChunkReload(error)) {
      reloadApplication();
      return;
    }

    let eventId: string | null = null;
    try {
      eventId = captureError(error, { ...errorInfo });
    } catch {
      /* monitoring not available */
    }

    console.error('Application runtime error:', error, errorInfo);
    this.setState({ errorInfo, eventId });
  }

  handleReload = () => {
    reloadApplication();
  };

  render() {
    if (this.state.hasError) {
      const { eventId } = this.state;
      const needsReload = isChunkLoadError(this.state.error);
      return (
        <div
          style={{
            padding: '2rem',
            textAlign: 'center',
            background: '#080808',
            color: '#F5EFE0',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '500px',
              padding: '3rem',
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid rgba(255,255,255,0.05)',
              borderRadius: '24px',
            }}
          >
            <h1
              style={{
                color: '#fff',
                fontSize: '2.5rem',
                marginBottom: '1rem',
                letterSpacing: '-1px',
                fontWeight: '700',
                fontFamily: '"Manrope", sans-serif',
              }}
            >
              {needsReload ? 'Page files could not load' : 'This page encountered an issue'}
            </h1>
            <p
              style={{
                margin: '1.5rem 0',
                lineHeight: '1.7',
                color: 'rgba(245, 239, 224, 0.6)',
                fontSize: '1.1rem',
              }}
            >
              {needsReload
                ? 'The application files could not load. Reload this page to try the current version.'
                : 'The page could not be displayed. Reload to try again.'}
            </p>

            <button
              onClick={this.handleReload}
              style={{
                marginTop: '1rem',
                padding: '1rem 2.5rem',
                background: '#D4AF37',
                color: '#000',
                border: 'none',
                borderRadius: '12px',
                cursor: 'pointer',
                fontWeight: '700',
                fontSize: '0.9rem',
                transition: 'transform 0.2s ease, filter 0.2s ease',
              }}
              onMouseOver={(e) => (e.currentTarget.style.filter = 'brightness(1.1)')}
              onMouseOut={(e) => (e.currentTarget.style.filter = 'brightness(1)')}
            >
              Reload page
            </button>

            <details
              style={{
                marginTop: '2.5rem',
                textAlign: 'left',
                background: 'rgba(0,0,0,0.3)',
                padding: '1.2rem',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.05)',
                fontSize: '0.8rem',
              }}
            >
              <summary style={{ cursor: 'pointer', color: '#D4AF37', fontWeight: '600' }}>
                Information for Support
              </summary>
              <div style={{ maxHeight: '200px', overflowY: 'auto', marginTop: '1rem' }}>
                <pre
                  style={{
                    fontSize: '0.75rem',
                    color: 'rgba(255,100,100,0.8)',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    margin: 0,
                  }}
                >
                  {this.state.error && this.state.error.toString()}
                </pre>
                <div style={{ fontSize: '0.7rem', color: '#444', marginTop: '1rem' }}>
                  {eventId ? `Reference ${eventId}` : 'No error reference available'}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#444', marginTop: '0.25rem' }}>
                  Version {getMonitoringRelease()}
                </div>
              </div>
            </details>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
