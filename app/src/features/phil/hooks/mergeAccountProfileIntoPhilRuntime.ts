type AccountRow = Record<string, unknown> | null | undefined;

/**
 * Merges Mind Light account center fields from `profiles` into `assistantRuntime.userProfile`
 * so Phil turns include up-to-date personal context. Only meaningful when `profile_id` matches
 * the signed-in user (call site is responsible).
 */
export function mergeAccountProfileIntoPhilRuntime(
  runtime: unknown,
  userId: string | null | undefined,
  accountProfile: AccountRow,
): unknown {
  if (!runtime || typeof runtime !== 'object' || !userId || !accountProfile) {
    return runtime;
  }
  const r = runtime as Record<string, unknown>;
  const existing =
    r.userProfile && typeof r.userProfile === 'object'
      ? { ...(r.userProfile as Record<string, unknown>) }
      : {};

  const fullName =
    (typeof accountProfile.full_name === 'string' && accountProfile.full_name) ||
    (typeof existing.full_name === 'string' && existing.full_name) ||
    (typeof existing.display_name === 'string' && existing.display_name) ||
    null;

  const mindlight_account_center = {
    phone: (accountProfile.phone as string) || null,
    job_title: (accountProfile.job_title as string) || null,
    department: (accountProfile.department as string) || null,
    birth_date: (accountProfile.birth_date as string) || null,
    emergency_contact_name: (accountProfile.emergency_contact_name as string) || null,
    emergency_contact_phone: (accountProfile.emergency_contact_phone as string) || null,
    profile_photo_set: Boolean(
      typeof accountProfile.avatar_url === 'string' && accountProfile.avatar_url.trim(),
    ),
  };

  const userProfile = {
    ...existing,
    profile_id: userId,
    id: (existing.id as string) || userId,
    full_name: fullName || (existing.full_name as string) || null,
    display_name:
      fullName || (existing.display_name as string) || (existing.full_name as string) || null,
    avatar_url:
      (typeof accountProfile.avatar_url === 'string' && accountProfile.avatar_url.trim()) ||
      (typeof existing.avatar_url === 'string' && existing.avatar_url.trim()) ||
      null,
    mindlight_account_center,
  };

  return { ...r, userProfile };
}
