import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

/**
 * True when the user is an active team member for the org or a platform admin.
 * Mirrors the Phil v2 membership gate.
 */
export async function userCanAccessNonprofit(
  admin: SupabaseClient,
  userId: string,
  nonprofitId: string,
): Promise<boolean> {
  const team = await admin
    .from('nonprofit_team')
    .select('id,status')
    .eq('nonprofit_id', nonprofitId)
    .eq('profile_id', userId)
    .eq('status', 'active')
    .maybeSingle();

  if (!team.error && team.data?.id) return true;

  const profile = await admin.from('profiles').select('user_type').eq('id', userId).maybeSingle();
  if (!profile.error && profile.data?.user_type === 'platform_admin') return true;

  const owner = await admin
    .from('nonprofits')
    .select('owner_id')
    .eq('id', nonprofitId)
    .maybeSingle();
  if (!owner.error && owner.data?.owner_id && owner.data.owner_id === userId) return true;

  return false;
}
