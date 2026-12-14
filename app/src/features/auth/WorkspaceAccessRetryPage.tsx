import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';

/**
 * WorkspaceAccessRetryPage
 * ────────────────────────
 * Shown when the workspace-access lookup (the membership snapshot that drives
 * dashboard routing) failed to load — a transient failure, NOT a verdict of
 * "no nonprofit". This screen reloads the snapshot automatically; on success it
 * forwards into `/dashboard` (which re-resolves to the correct workspace), and
 * only after repeated hard failures does it surface manual recovery options.
 *
 * This exists so a valid admin who hits a network blip / edge cold-start is
 * never dead-ended on the "claim a dashboard" help page.
 */
const AUTO_RETRY_ATTEMPTS = 3;
const AUTO_RETRY_DELAYS_MS = [600, 1200, 2400];

const cardStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '480px',
  background: '#ffffff',
  border: '1px solid #e9e5dc',
  borderRadius: '20px',
  padding: 'clamp(1.35rem, 2.6vh, 2rem) clamp(1.25rem, 2vw, 1.75rem)',
  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const WorkspaceAccessRetryPage = () => {
  const { user } = useAuth() as { user?: { id?: string | null; email?: string | null } | null };
  const { fetchProfile } = useProfile();
  const navigate = useNavigate();

  const [status, setStatus] = useState<'retrying' | 'failed'>('retrying');
  const mountedRef = useRef(true);
  const runningRef = useRef(false);

  const attemptReload = useCallback(async (): Promise<boolean> => {
    if (!user?.id) {
      navigate('/login', { replace: true });
      return true;
    }
    const reloaded = await fetchProfile(user.id, { silent: true });
    // A successful snapshot clears the failure flag. Hand off to /dashboard,
    // which re-resolves to the correct workspace (or the user's true home).
    if (reloaded && !reloaded.workspaceAccessLookupFailed) {
      navigate('/dashboard', { replace: true });
      return true;
    }
    return false;
  }, [fetchProfile, navigate, user?.id]);

  const runAutoRetries = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setStatus('retrying');

    for (let attempt = 0; attempt < AUTO_RETRY_ATTEMPTS; attempt += 1) {
      if (!mountedRef.current) {
        runningRef.current = false;
        return;
      }
      const recovered = await attemptReload();
      if (recovered) {
        runningRef.current = false;
        return;
      }
      await wait(AUTO_RETRY_DELAYS_MS[attempt] ?? 2400);
    }

    runningRef.current = false;
    if (mountedRef.current) setStatus('failed');
  }, [attemptReload]);

  useEffect(() => {
    mountedRef.current = true;
    void runAutoRetries();
    return () => {
      mountedRef.current = false;
    };
  }, [runAutoRetries]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(180deg, #F8F4EA 0%, #F4EEE1 100%)',
        padding: '1.5rem',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div style={cardStyle}>
        <h1
          style={{ margin: '0 0 0.6rem', fontSize: '1.45rem', lineHeight: 1.15, color: '#0B0B0B' }}
        >
          {status === 'retrying'
            ? 'Reconnecting your workspace'
            : 'Still having trouble connecting'}
        </h1>
        <p style={{ margin: '0 0 1rem', fontSize: '14px', lineHeight: 1.6, color: '#514c47' }}>
          {status === 'retrying' ? (
            <>
              {user?.email ? (
                <>
                  Hang tight — we&apos;re reloading the workspace for <strong>{user.email}</strong>.
                  This usually takes a moment.
                </>
              ) : (
                <>Hang tight — we&apos;re reloading your workspace. This usually takes a moment.</>
              )}
            </>
          ) : (
            <>
              We couldn&apos;t reach your workspace after a few tries. This is almost always a
              temporary connection issue, not a problem with your account.
            </>
          )}
        </p>

        {status === 'retrying' ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              padding: '12px 14px',
              borderRadius: '12px',
              background: '#faf7ef',
              border: '1px solid rgba(28, 23, 15, 0.08)',
              fontSize: '13px',
              color: '#3e3e3c',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                border: '2px solid #D4AF37',
                borderTopColor: 'transparent',
                display: 'inline-block',
                animation: 'mlf-access-retry-spin 0.8s linear infinite',
              }}
            />
            <span>Checking your nonprofit access…</span>
            <style>{`@keyframes mlf-access-retry-spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => void runAutoRetries()}
              style={{
                width: '100%',
                textAlign: 'center',
                padding: '13px',
                background: '#D4AF37',
                border: 'none',
                borderRadius: '12px',
                color: '#0B0B0B',
                fontWeight: 700,
                fontSize: '14px',
                letterSpacing: '-0.005em',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Try again
            </button>
            <a
              href="mailto:support@mindlight.studio?subject=Trouble%20loading%20my%20nonprofit%20workspace"
              style={{
                textAlign: 'center',
                color: '#6b7280',
                fontSize: '13px',
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Contact support
            </a>
            <Link
              to="/create-account"
              style={{
                textAlign: 'center',
                color: '#9aa0a6',
                fontSize: '12px',
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              I don&apos;t have a workspace yet
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default WorkspaceAccessRetryPage;
