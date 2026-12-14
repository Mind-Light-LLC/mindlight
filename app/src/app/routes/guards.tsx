import React, { type ReactElement, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import {
  INERT_STAKEHOLDER_PRINCIPAL,
  StakeholderPrincipalProvider,
  useStakeholderPrincipal,
} from '@contexts/StakeholderPrincipalContext';
import { useProfile } from '@contexts/UserProfileContext';
import { DashboardAccessRoute, ProtectedRoute } from '@features/auth';
import { readActiveWorkspaceId } from '@lib/auth/activeWorkspace';
import { hasPendingClaimInStorage, resolveDashboardAccess } from '@lib/dashboardAccess';
import { isDashboardEligibleStakeholder, resolveWorkspaceScope } from '@lib/stakeholderScope';

type ProtectRole = string | undefined;

function StakeholderPrincipalBoundary({ children }: { children: ReactNode }): ReactElement {
  const { user } = useAuth();
  const outer = useStakeholderPrincipal();
  if (outer !== INERT_STAKEHOLDER_PRINCIPAL) {
    return <>{children}</>;
  }
  const uid = typeof user?.id === 'string' && user.id.trim() ? user.id.trim() : null;
  return (
    <StakeholderPrincipalProvider enabled={Boolean(uid)} userId={uid}>
      {children}
    </StakeholderPrincipalProvider>
  );
}

export function withStakeholderPrincipal(children: ReactNode): ReactElement {
  return <StakeholderPrincipalBoundary>{children}</StakeholderPrincipalBoundary>;
}

function StakeholderDashboardAccessGate({ children }: { children: ReactNode }): ReactElement {
  const { user, loading: authLoading } = useAuth();
  const { profile, profileLoading } = useProfile();
  const { id } = useParams<{ id?: string }>();
  const stakeholder = useStakeholderPrincipal();

  if (!authLoading && Boolean(user?.id)) {
    const legacyAccess = resolveDashboardAccess({
      user,
      profile,
      requestedNonprofitId: id,
      hasPendingClaim: hasPendingClaimInStorage(),
      lastActiveNonprofitId: readActiveWorkspaceId(),
    });

    const hasActivePrincipal = Boolean(stakeholder.activeMembership);
    const eligibleStakeholder = isDashboardEligibleStakeholder({
      identityType:
        stakeholder.principalKind ??
        (typeof profile?.user_type === 'string' ? profile.user_type : null),
      hasActivePrincipalMembership: hasActivePrincipal,
      multiStakeholderFlagEnabled: hasActivePrincipal,
    });

    if (hasActivePrincipal && eligibleStakeholder) {
      const scope = resolveWorkspaceScope({
        nonprofitId: typeof profile?.nonprofit_id === 'string' ? profile.nonprofit_id : null,
        activePrincipalId: stakeholder.activePrincipal?.id ?? null,
        targetNonprofitId: stakeholder.targetNonprofitId,
      });

      const matchesRequestedScope =
        !id ||
        id === scope.workspaceScopeId ||
        id === stakeholder.activePrincipal?.id ||
        id === stakeholder.targetNonprofitId ||
        stakeholder.memberships.some(
          (m) => m.principalId === id || m.principal?.linkedNonprofitId === id,
        ) ||
        stakeholder.activeGrants.some((g) => g.grantorNonprofitId === id);

      if (matchesRequestedScope && scope.canMountSceneOverlays) {
        return <>{children}</>;
      }
      if (!matchesRequestedScope && legacyAccess.outcome !== 'allow') {
        return <Navigate to="/dashboard" replace />;
      }
    }

    if (legacyAccess.outcome !== 'allow' && (profileLoading || stakeholder.isLoading)) {
      return (
        <div
          data-testid="dashboard-access-loading"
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
  }

  return <DashboardAccessRoute>{children}</DashboardAccessRoute>;
}

export function withProtectedRoute(children: ReactNode, requiredRole?: ProtectRole): ReactElement {
  return <ProtectedRoute requiredRole={requiredRole}>{children}</ProtectedRoute>;
}

export function withDashboardAccess(children: ReactNode): ReactElement {
  return withStakeholderPrincipal(
    <StakeholderDashboardAccessGate>{children}</StakeholderDashboardAccessGate>,
  );
}
