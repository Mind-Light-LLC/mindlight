import { Link } from 'react-router';
import WhiteGloveConsole from './WhiteGloveConsole';

/**
 * /admin/white-glove route entry.
 *
 * Auth: the route is mounted with `withProtectedRoute(..., 'platform_admin')`
 * (see protectedProductRoutes), which resolves `profiles.user_type` and only
 * admits platform admins. This mirrors how the previous AETHER admin surface
 * gated its tabs; per-call authorization is additionally enforced server-side
 * (RLS is_admin short-circuit, edge tier checks), so this shell adds chrome,
 * not security.
 *
 * Composition note: follows the admin-telemetry standalone-route pattern
 * (src/features/admin-telemetry/components/PhilLlmHealthRoute.tsx). The chrome
 * is intentionally minimal until a broader admin shell lands.
 */
const WhiteGloveRoute = () => (
  <main
    style={{
      minHeight: '100vh',
      background: '#0a0a0a',
      padding: '2.5rem 1.5rem 4rem',
    }}
  >
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <nav style={{ marginBottom: '1rem', fontSize: '0.75rem', color: '#666' }}>
        <Link to="/dashboard" style={{ color: '#888', textDecoration: 'none' }}>
          Dashboard
        </Link>{' '}
        / White-glove onboarding
      </nav>
      <WhiteGloveConsole />
    </div>
  </main>
);

export default WhiteGloveRoute;
