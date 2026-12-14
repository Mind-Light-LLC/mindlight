import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROFILE DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * All data access for the profiles table.
 * Extracted from dashboardApi to enforce single-responsibility.
 */

export const profileApi = {
  /**
   * Get a profile by user ID.
   * @param {string} id - User UUID
   * @param {object} [options] - { select }
   */
  getProfile: (id: string, options: { select?: string } = {}) => api.get('profiles', id, options),

  /**
   * Update a profile by user ID.
   * @param {string} id - User UUID
   * @param {object} data - Partial profile fields
   */
  updateProfile: (id: string | number, data: Record<string, unknown>) =>
    api.update('profiles', id, data),

  /**
   * Record the account-type door chosen at create-account (donor|funder|nonprofit).
   * Writes only the caller's own profiles.account_intent via the set_account_intent
   * SECURITY DEFINER RPC. Declarative intent only; never sets a privileged user_type.
   */
  setAccountIntent: (intent: 'donor' | 'funder' | 'nonprofit') =>
    api.rpc('set_account_intent', { p_intent: intent }),

  /**
   * Capability rows for the calling user, one per nonprofit they can act on.
   * Read by UserProfileContext to resolve the active workspace's permissions.
   */
  getUserCapabilities: () => api.rpc('get_user_capabilities'),

  /**
   * Query profiles with a custom builder function.
   * @param {Function} builder - (query) => query.eq(...).order(...)
   */
  queryProfiles: (builder: (q: any) => any) => api.query('profiles', builder),

  /**
   * List profiles with filters and options.
   * @param {object} [filters] - Key-value filter pairs
   * @param {object} [options] - { limit, offset, orderBy, ... }
   */
  listProfiles: (filters: Record<string, unknown>, options?: Record<string, unknown>) =>
    api.list('profiles', filters, options),

  /**
   * Upload a user avatar.
   * @param {string} fileName - Target filename in the avatars bucket
   * @param {Blob|File} file - The image file
   */
  uploadAvatar: (fileName, file) => api.upload('avatars', fileName, file),
};

export default profileApi;
