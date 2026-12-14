import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import { getSessionAuth, isAuthConfigured, provisionSsoMembershipAuth } from '@api/domains/auth';
import { isSafeInternalPath, resolvePostAuthLandingPath } from '@lib/auth/postAuthLanding';
import { useProfile } from '@contexts/UserProfileContext';

/**
 * Enterprise SAML return leg.
 *
 * `signInWithSsoAuth` sends the identity provider to `/auth/sso/callback`. Until this
 * route existed the redirect landed on nothing, so the whole SSO spine terminated in a
 * 404 no matter how the IdP was configured.
 *
 * Distinct from `/auth/oauth/callback` (community Google sign-in) for one reason that is
 * not cosmetic: an SSO session is the only kind that can be bound to an organisation.
 * `provisionSsoMembershipAuth` runs here and nowhere else, and it must run BEFORE the
 * profile is read, because the membership row it creates is what
 * `resolvePostAuthLandingPath` reads to decide between a workspace and `/no-workspace`.
 * Reversing those two lands a correctly provisioned user on the no-workspace screen.
 */
export default function AuthSsoCallback() {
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
          setError(
            'Your organisation signed you in, but the session did not reach us. Please try again from the sign-in page.',
          );
          return;
        }

        // Server-side and idempotent. A null return means the user is genuinely signed
        // in but unbound: the edge function refuses a session not established via SSO,
        // and it cannot be retried into success from here. They land on the normal
        // no-workspace surface rather than an error screen, which is the honest state.
        await provisionSsoMembershipAuth();

        if (cancelled) return;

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

        const nextParam = searchParams.get('next');
        const safeNext = nextParam && isSafeInternalPath(nextParam) ? nextParam : null;

        const { path } = resolvePostAuthLandingPath({
          user: { id: session.user.id },
          profile: resolvedProfile,
        });

        navigate(safeNext && path === '/map' ? safeNext : path, { replace: true });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Single sign-on failed.');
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
            onClick={() => navigate('/login', { replace: true })}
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
            Back to sign-in
          </button>
        </>
      ) : (
        <>
          <Loader2 size={32} color="#D4AF37" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ margin: 0, opacity: 0.7, fontSize: '0.9rem' }}>
            Finishing sign-in with your organisation…
          </p>
        </>
      )}
    </div>
  );
}
