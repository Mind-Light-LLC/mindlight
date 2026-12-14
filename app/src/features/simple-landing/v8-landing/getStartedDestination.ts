import type { AudienceRoleKey } from './positionPersonasData';

export interface GetStartedProfileShape {
  user_type?: string | null;
  nonprofit_id?: string | null;
  account_intent?: string | null;
  workspaceAccess?: {
    accessState?: string;
    nonprofitId?: string | null;
    identityType?: string;
  } | null;
}

const DASHBOARD_TYPES = new Set([
  'nonprofit_admin',
  'nonprofit_member',
  'staff',
  'admin',
  'platform_admin',
]);

const ROLE_TO_DOOR: Readonly<Record<AudienceRoleKey, string>> = {
  staff: 'nonprofit',
  board: 'board',
  foundations: 'foundation',
  corporate: 'corporate',
  donors_volunteers: 'donor',
  beneficiaries: 'beneficiary',
};

/**
 * Resolve the destination when clicking "Get started" from the home page:
 * - Signed-in users with a workspace or profile go directly into their workspace.
 * - Everyone else goes to the Choose Your Role page on Create Your Account.
 */
export function resolveGetStartedDestination({
  userId,
  profile,
  profileLoading,
  selectedRole,
}: {
  userId?: string | null;
  profile?: GetStartedProfileShape | null;
  profileLoading?: boolean;
  selectedRole?: AudienceRoleKey | null;
}): string {
  if (userId) {
    const ws = profile?.workspaceAccess ?? null;
    if (
      (ws?.accessState === 'active_admin' || ws?.accessState === 'active_member') &&
      ws.nonprofitId
    ) {
      return `/dashboard/${encodeURIComponent(ws.nonprofitId)}`;
    }
    if (
      DASHBOARD_TYPES.has(ws?.identityType || profile?.user_type || 'donor') &&
      profile?.nonprofit_id
    ) {
      return `/dashboard/${encodeURIComponent(profile.nonprofit_id)}`;
    }
    if (profile?.user_type !== 'platform_admin' && profile?.account_intent === 'funder') {
      return '/funder';
    }
    if (profileLoading || profile?.user_type) {
      return '/dashboard';
    }
  }

  const door = selectedRole ? ROLE_TO_DOOR[selectedRole] : 'nonprofit';
  return `/create-account?type=${encodeURIComponent(door)}`;
}
