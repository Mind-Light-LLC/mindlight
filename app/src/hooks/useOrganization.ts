import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '@api';
import { useAuth } from '@/contexts/AuthContext';

/**
 * useOrganization — Unified hook for organizational context.
 *
 * Automatically resolves the current user's nonprofit affiliation
 * and fetches the core organization data (org details, team, and AI usage).
 */
export function useOrganization() {
  const { user } = useAuth();

  // 1. Resolve Nonprofit ID
  const {
    data: nonprofitId,
    isLoading: isResolving,
    error: resolveError,
  } = useQuery({
    queryKey: ['nonprofitId', user?.id],
    queryFn: () => dashboardApi.resolveNonprofitId(user?.id),
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 30, // 30 mins
  });

  // 2. Fetch Full Organization Context
  const {
    data: context,
    isLoading: isFetchingContext,
    error: fetchError,
    refetch,
  } = useQuery({
    queryKey: ['orgContext', nonprofitId],
    queryFn: () => dashboardApi.getOrganizationContext(nonprofitId),
    enabled: !!nonprofitId,
    staleTime: 1000 * 60 * 5, // 5 mins
  });

  // 3. Resolve User Role
  const userRole = (() => {
    if (!context?.team || !user) return 'donor';

    // Platform admin from profile.user_type (resolved by DB trigger)
    if (user.user_type === 'platform_admin') return 'admin';

    const member = context.team.find((m) => m.profile_id === user.id);
    if (!member) {
      if (context.org?.created_by === user.id) return 'admin';
      return 'donor';
    }

    const adminRoles = ['founder', 'executive_director', 'admin'];
    return adminRoles.includes(member.role) ? 'admin' : 'staff';
  })();

  return {
    org: context?.org || null,
    team: context?.team || [],
    usage: context?.usage || null,
    nonprofitId,
    userRole,
    isLoading: isResolving || isFetchingContext,
    error: resolveError || fetchError || context?.error,
    refresh: refetch,
    isReady: !!context?.org && !isResolving && !isFetchingContext,
  };
}
