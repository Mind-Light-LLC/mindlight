import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import { getSessionAuth, isAuthConfigured } from '@api/domains/auth';
import { isSafeInternalPath, resolvePostAuthLandingPath } from '@lib/auth/postAuthLanding';
import { useProfile } from '@contexts/UserProfileContext';

/**
 * Supabase OAuth redirect handler (community Google sign-in).
 * Separate from /auth/google/callback (Google Workspace integration).
 */
export default function AuthOAuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { fetchProfile } = useProfile();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const finish = async () => {
      if (!isAuthConfigured()) {
        setError('Authentication is not configured.');
        return;
      }

      try {
        const {
          data: { session },
          error: sessionError,
        } = await getSessionAuth();
        if (sessionError) throw sessionError;
        if (!session?.user) {
          setError('Sign-in could not be completed. Please try again from the map.');
          return;
        }

        let resolvedProfile: Record<string, unknown> | null = null;
        try {
          const fetched = await fetchProfile(session.user.id, { silent: true });
          if (fetched && typeof fetched === 'object') {
            resolvedProfile = fetched as Record<string, unknown>;
          }
        } catch {
          /* profile may load on next tick */
        }

        if (cancelled) return;

        // Use the shared guard, not a local copy: the inline version this
        // replaced missed `/\evil.com`, which some browsers normalize to a
        // protocol-relative URL. The Provider/QuickBooks/HubSpot callbacks
        // already route their returnUrl through isSafeInternalPath.
        const nextParam = searchParams.get('next');
        const safeNext = nextParam && isSafeInternalPath(nextParam) ? nextParam : null;

        const { path } = resolvePostAuthLandingPath({
          user: { id: session.user.id },
          profile: resolvedProfile,
        });

        navigate(safeNext && path === '/map' ? safeNext : path, { replace: true });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Sign-in failed.');
        }
      }
    };

    void finish();
    return () => {
      cancelled = true;
    };
  }, [fetchProfile, navigate, searchParams]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0a0a0a',
        color: '#fff',
        fontFamily: 'Manrope, sans-serif',
        gap: '1rem',
        padding: '2rem',
      }}
    >
      {error ? (
        <>
          <p style={{ margin: 0, maxWidth: 360, textAlign: 'center', lineHeight: 1.5 }}>{error}</p>
          <button
            type="button"
            onClick={() => navigate('/map', { replace: true })}
            style={{
              padding: '0.75rem 1.25rem',
              borderRadius: 12,
              border: 'none',
              background: '#D4AF37',
              color: '#000',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Back to map
          </button>
        </>
      ) : (
        <>
          <Loader2 size={32} color="#D4AF37" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ margin: 0, opacity: 0.7, fontSize: '0.9rem' }}>Finishing sign-in…</p>
        </>
      )}
    </div>
  );
}
