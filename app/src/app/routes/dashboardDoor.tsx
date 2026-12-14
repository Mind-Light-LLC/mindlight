/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import type { ReactElement } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { isNonprofitPublicId } from '@api';
import { useAuth } from '@contexts/AuthContext';
import {
  INERT_STAKEHOLDER_PRINCIPAL,
  StakeholderPrincipalProvider,
  useStakeholderPrincipal,
} from '@contexts/StakeholderPrincipalContext';
import { useProfile } from '@contexts/UserProfileContext';
import { listWorkspaceMembershipIds } from '@lib/dashboardAccess';
import { isConfirmedNonprofitId } from '@lib/dashboardPathFor';
import { isDashboardEligibleStakeholder, isDashboardStakeholderKind } from '@lib/stakeholderScope';
import { lazyRoute } from '@/app/routes/lazyRoute';
import { withDashboardAccess } from '@/app/routes/guards';

/**
 * The one dashboard door (workspace reshape + multi-stakeholder orchestration D-2026-12-05a).
 *
 * Handles both bare `/dashboard` and `/dashboard/:id`:
 * - Authenticated non-nonprofit stakeholder principals (`board`, `foundation`, `corporate`,
 *   `donor`, `beneficiary`) with an active `principal_memberships` row open `<NonprofitDashboardV2 />`
 *   directly on `/dashboard` (or `/dashboard/:scopeId`) without bouncing through `DashboardRedirect`.
 * - Legacy nonprofit users and unconfirmed non-member UUID aliases preserve 100% of existing
 *   `DashboardRedirectRoute` resolution.
 */

const NonprofitDashboardV2 = lazyRoute(() => import('@features/dashboard/NonprofitDashboardV2'));
export const DashboardRedirectRoute = lazyRoute(
  () => import('@features/dashboard/DashboardRedirect'),
);

function DashboardDoorInner(): ReactElement {
  const { id } = useParams<{ id?: string }>();
  useLocation();
  const { user, loading: authLoading } = useAuth();
  const { profile, profileLoading } = useProfile();
  const stakeholder = useStakeholderPrincipal();

  const knownMemberIds = listWorkspaceMembershipIds(profile);
  const hasLegacyNonprofit =
    Boolean(profile?.nonprofit_id) ||
    knownMemberIds.length > 0 ||
    profile?.user_type === 'nonprofit_admin' ||
    profile?.user_type === 'volunteer' ||
    profile?.user_type === 'platform_admin';

  const hasActiveNonNonprofitPrincipal =
    Boolean(stakeholder.activeMembership) &&
    isDashboardStakeholderKind(stakeholder.principalKind) &&
    isDashboardEligibleStakeholder({
      identityType: stakeholder.principalKind,
      hasActivePrincipalMembership: true,
      multiStakeholderFlagEnabled: true,
    });

  if (!id) {
    if (hasActiveNonNonprofitPrincipal) {
      return withDashboardAccess(<NonprofitDashboardV2 />);
    }
    if (
      !authLoading &&
      Boolean(user?.id) &&
      !hasLegacyNonprofit &&
      (profileLoading || stakeholder.isLoading)
    ) {
      return (
        <div
          data-testid="dashboard-redirect-loading"
          aria-busy="true"
          style={{
            minHeight: '100dvh',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            background: 'var(--ml-color-bg-app, #faf9f6)',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          Opening your workspace...
        </div>
      );
    }
    return <DashboardRedirectRoute />;
  }

  const isKnownStakeholderScope =
    id === stakeholder.activePrincipal?.id ||
    id === stakeholder.targetNonprofitId ||
    id === stakeholder.workspaceScopeId ||
    stakeholder.memberships.some(
      (m) => m.principalId === id || m.principal?.linkedNonprofitId === id,
    ) ||
    stakeholder.activeGrants.some((g) => g.grantorNonprofitId === id);

  const isKnownMemberId = knownMemberIds.includes(id) || isKnownStakeholderScope;

  if (isNonprofitPublicId(id) && !isConfirmedNonprofitId(id) && !isKnownMemberId) {
    if (!authLoading && Boolean(user?.id) && stakeholder.isLoading) {
      return (
        <div
          data-testid="dashboard-redirect-loading"
          aria-busy="true"
          style={{
            minHeight: '100dvh',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            background: 'var(--ml-color-bg-app, #faf9f6)',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          Opening your workspace...
        </div>
      );
    }
    return <DashboardRedirectRoute />;
  }

  return withDashboardAccess(<NonprofitDashboardV2 />);
}

export function DashboardDoor(): ReactElement {
  const { user } = useAuth();
  const outer = useStakeholderPrincipal();
  if (outer !== INERT_STAKEHOLDER_PRINCIPAL) {
    return <DashboardDoorInner />;
  }
  const uid = typeof user?.id === 'string' && user.id.trim() ? user.id.trim() : null;
  return (
    <StakeholderPrincipalProvider enabled={Boolean(uid)} userId={uid}>
      <DashboardDoorInner />
    </StakeholderPrincipalProvider>
  );
}

export function NavigateToDashboardDoor({ withId = false }: { withId?: boolean }): ReactElement {
  const { id } = useParams<{ id?: string }>();
  const { search, hash } = useLocation();
  const target = withId && id ? `/dashboard/${id}` : '/dashboard';
  return <Navigate to={`${target}${search}${hash}`} replace />;
}

export function NavigateToDashboardTab({ tab }: { tab: string }): ReactElement {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.delete('legacy');
  params.set('tab', tab);
  return <Navigate to={`/dashboard?${params.toString()}${hash}`} replace />;
}
