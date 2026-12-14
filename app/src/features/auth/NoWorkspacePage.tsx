import React from 'react';
import { Link } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';

/**
 * NoWorkspacePage
 * ───────────────
 * The honest answer for an identity that has no nonprofit workspace and is not
 * supposed to have one.
 *
 * The workspace is a nonprofit product. Donors and funders live on the map, and
 * a donor asking for `/dashboard` was previously handled two bad ways: either a
 * silent bounce to `/map`, which never says why the dashboard vanished, or
 * `/access-retry`, which spends about four seconds retrying a lookup and then
 * blames a "temporary connection issue" for a state that is permanent and
 * correct. Neither told the truth, and one of them was slow about it.
 *
 * This screen renders from the profile the app already holds. It performs NO
 * fetch and NO retry, so it paints as fast as the router can mount it. That is
 * the point: the app already knows this account is not a nonprofit account.
 *
 * It is not a privilege boundary. It never grants access; it explains an
 * absence. RLS remains the only thing standing between an identity and another
 * organization's data.
 */

const cardStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '480px',
  background: '#ffffff',
  border: '1px solid #e9e5dc',
  borderRadius: '20px',
  padding: 'clamp(1.35rem, 2.6vh, 2rem) clamp(1.25rem, 2vw, 1.75rem)',
  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
};

const primaryStyle: React.CSSProperties = {
  display: 'block',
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
  textDecoration: 'none',
};

const secondaryStyle: React.CSSProperties = {
  textAlign: 'center',
  color: '#6b7280',
  fontSize: '13px',
  fontWeight: 500,
  textDecoration: 'none',
};

const quietStyle: React.CSSProperties = {
  textAlign: 'center',
  color: '#9aa0a6',
  fontSize: '12px',
  fontWeight: 500,
  textDecoration: 'none',
};

const NoWorkspacePage = () => {
  const { user } = useAuth() as { user?: { email?: string | null } | null };
  const { profile } = useProfile() as { profile: Record<string, unknown> | null };
  // Same split DiscoveryMapAuthButton makes: funder intent reads Portfolio and
  // lands on /funder, a donor reads My giving and lands on /giving. The map's
  // resolveDiscoveryPersonaLens also requires "no workspace", which routing has
  // already established by the time anything renders here.
  const isFunder = profile?.account_intent === 'funder';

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
          {isFunder ? 'Your funder account' : 'Your giving account'}
        </h1>
        <p style={{ margin: '0 0 1.15rem', fontSize: '14px', lineHeight: 1.6, color: '#514c47' }}>
          {user?.email ? <strong>{user.email}</strong> : 'This account'} is not attached to a
          nonprofit workspace. The workspace is where a nonprofit team runs its programs, finances
          and grants, so it only exists for organizations.{' '}
          {isFunder
            ? 'Your view of the network is the giving map and your funder portfolio.'
            : 'Everything you need is on the giving map.'}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <Link to={isFunder ? '/funder' : '/map'} style={primaryStyle}>
            {isFunder ? 'Open your funder view' : 'Open the giving map'}
          </Link>
          <Link to={isFunder ? '/map' : '/giving'} style={secondaryStyle}>
            {isFunder ? 'Explore the giving map' : 'My giving'}
          </Link>
          <Link to="/create-account" style={quietStyle}>
            I run a nonprofit and need a workspace
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NoWorkspacePage;
