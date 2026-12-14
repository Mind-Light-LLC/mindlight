/**
 * @module UserProfileContext
 *
 * Separated from AuthContext to prevent unnecessary re-renders.
 * Auth state changes (token refresh, tab focus) don't cause components
 * that only need profile data to re-render.
 *
 * Profile data includes user_type and nonprofit_id, both resolved at the
 * database level by the `resolve_user_identity()` trigger.
 * Donor-linked records remain useful for donor history, but they are never
 * authoritative for dashboard authorization.
 *
 * ## Hook: useProfile()
 * @returns {Object}
 * @property {Object|null} profile        - Profile row from `profiles` table
 * @property {boolean}     profileLoading - True while fetching
 * @property {Function}    fetchProfile   - (userId: string) => Promise<Object|null>
 * @property {Function}    clearProfile   - () => void — called on sign-out
 *
 * ### Key profile properties:
 * - profile.user_type     — 'donor' | 'nonprofit_admin' | 'volunteer' | 'platform_admin'
 * - profile.nonprofit_id  — UUID of associated nonprofit (or null)
 * - profile.capabilities  — string[] of feature flags for the active nonprofit
 */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { dashboardApi } from '@api';
import { profileApi } from '@api/domains/profile';
import { listWorkspaceMembershipIds } from '@lib/dashboardAccess';
import { readActiveWorkspaceId } from '@lib/auth/activeWorkspace';
import { identifyUser } from '@lib/monitoring';

// ═══════════════════════════════════════════════════════════════════════════════
// USER PROFILE CONTEXT
// Separated from AuthContext to prevent unnecessary re-renders.
// Auth state changes (token refresh, session events) won&apos;t cause components
// that only need profile data to re-render.
// ═══════════════════════════════════════════════════════════════════════════════

export type UserProfileContextValue = {
  profile: Record<string, unknown> | null;
  profileLoading: boolean;
  fetchProfile: (
    uid?: string | null,
    options?: { silent?: boolean },
  ) => Promise<Record<string, unknown> | null>;
  clearProfile: () => void;
};

/** Avoid `clearProfile is not a function` when a consumer mounts outside the provider (or during HMR). */
const USER_PROFILE_CONTEXT_DEFAULT: UserProfileContextValue = {
  profile: null,
  profileLoading: false,
  fetchProfile: async () => {
    if (import.meta.env.DEV) {
      console.warn('[UserProfileContext] fetchProfile called outside UserProfileProvider');
    }
    return null;
  },
  clearProfile: () => {},
};

const UserProfileContext = createContext<UserProfileContextValue>(USER_PROFILE_CONTEXT_DEFAULT);

/**
 * Exported so the admin-only Workspace Preview can re-provide a synthetic
 * profile to a subtree (preview a donor/nonprofit workspace without a separate
 * login). Not for general use — consume profile via `useProfile()`.
 */
export { UserProfileContext };

export const useProfile = () => useContext(UserProfileContext);

// ═══════════════════════════════════════════════════════════════════════════════
// RETRY LOGIC (shared utility)
// ═══════════════════════════════════════════════════════════════════════════════
const withRetry = async (fn, maxRetries = 4, baseDelay = 800) => {
  let lastError;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isRetryable =
        error.message?.includes('fetch') ||
        error.message?.includes('network') ||
        error.code === 'PGRST116' ||
        error.status === 503 ||
        error.status === 429;

      if (!isRetryable || attempt === maxRetries - 1) throw error;

      // Start with a quicker retry (e.g. 500ms) for DB trigger latency, then exponential
      const delay = attempt === 0 ? 500 : baseDelay * Math.pow(1.5, attempt);
      // Marker has to sit on the console line itself; prettier had wrapped the call
      // and stranded it above, which silently disabled the suppression.
      const retryNotice = `Profile fetch retry ${attempt + 1}/${maxRetries} after ${delay}ms (Code: ${error.code || 'Network'})`;
      console.log(retryNotice); // pre-commit-guard-allow
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
};

export type UserProfileProviderProps = {
  children: React.ReactNode;
  userId?: string | null;
};

export const UserProfileProvider = ({ children, userId }: UserProfileProviderProps) => {
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const mountedRef = useRef(true);

  // ═══════════════════════════════════════════════════════════════════════════
  // PROFILE FETCHING
  // user_type and nonprofit_id are now resolved at the database level
  // by the handle_new_user trigger and resolve_user_identity() function.
  // This is now a single query instead of 3-5 parallel queries.
  // ═══════════════════════════════════════════════════════════════════════════
  const fetchProfile = useCallback(
    async (uid?: string | null, options?: { silent?: boolean }) => {
      const targetUid = uid || userId;
      if (!targetUid) return null;

      const silent = Boolean(options?.silent);
      if (!silent) {
        setProfileLoading(true);
      }
      try {
        // The profile row and the workspace-access snapshot are independent
        // reads, so fire them concurrently instead of serially — the pill and
        // dashboard routing both wait on the slower of the two, not their sum.
        // Workspace access is wrapped so a transient failure is flagged (not
        // fatal), matching the recovery behavior below.
        const [{ data, error }, accessOutcome] = await Promise.all([
          withRetry(async () => dashboardApi.getProfile(targetUid)),
          (async (): Promise<{
            workspaceAccess: Record<string, unknown> | null;
            failed: boolean;
          }> => {
            try {
              const accessRes = await withRetry(async () => {
                const res = await dashboardApi.getMyWorkspaceAccess();
                // invoke() resolves with { data: null, error } instead of
                // throwing, so surface the error to withRetry's transient
                // -failure detection.
                if (res?.error) throw res.error;
                return res;
              });
              return { workspaceAccess: accessRes?.data || null, failed: false };
            } catch (accessError) {
              console.error('Workspace access lookup failed after retries:', accessError); // pre-commit-guard-allow
              return { workspaceAccess: null, failed: true };
            }
          })(),
        ]);

        if (error) {
          // Profile might not exist yet for new OAuth users
          if (error.code === 'PGRST116') {
            console.log('Profile not found, may be a new user'); // pre-commit-guard-allow
            if (mountedRef.current) {
              setProfile(null);
              setProfileLoading(false);
            }
            return null;
          }
          throw error;
        }

        // user_type and nonprofit_id remain on profiles for compatibility, but
        // dashboard routing should now trust the dedicated workspace-access
        // snapshot returned by nonprofit-api. This prevents auth bugs where
        // membership tables and profile cache drift out of sync.
        // The workspace-access snapshot is the AUTHORITY for dashboard routing,
        // so a transient failure here must never be mistaken for "no nonprofit
        // match" — that is what dead-ends valid admins on the access-help page.
        const workspaceAccess = accessOutcome.workspaceAccess;
        const workspaceAccessLookupFailed = accessOutcome.failed;

        const mergedData = data
          ? {
              ...data,
              workspaceAccess,
              // Fetch capabilities if the user belongs to a nonprofit
              capabilities: [],
            }
          : workspaceAccess
            ? {
                id: targetUid,
                full_name: '',
                user_type: workspaceAccess.identityType || 'donor',
                nonprofit_id: workspaceAccess.nonprofitId || null,
                workspaceAccess,
                capabilities: [],
              }
            : null;

        // Carry the lookup-failure signal onto the profile so dashboard routing
        // can send the user to a retry surface rather than the dead-end help page.
        if (mergedData) {
          mergedData.workspaceAccessLookupFailed = workspaceAccessLookupFailed;
        }

        const membershipIds = listWorkspaceMembershipIds({ workspaceAccess });
        const stickyWorkspaceId = readActiveWorkspaceId();
        const stickyValid =
          stickyWorkspaceId && membershipIds.includes(stickyWorkspaceId) ? stickyWorkspaceId : null;
        const primaryWorkspaceId =
          typeof workspaceAccess?.nonprofitId === 'string' && workspaceAccess.nonprofitId
            ? workspaceAccess.nonprofitId
            : membershipIds[0] || null;
        const activeWorkspaceId =
          stickyValid ||
          primaryWorkspaceId ||
          (typeof mergedData?.nonprofit_id === 'string' ? mergedData.nonprofit_id : null);

        if (mergedData && activeWorkspaceId && mergedData.nonprofit_id !== activeWorkspaceId) {
          mergedData.nonprofit_id = activeWorkspaceId;
        }

        // Fetch capabilities only if user has an active nonprofit association.
        if (mergedData?.nonprofit_id && workspaceAccess?.accessState !== 'pending_member') {
          try {
            const capRes = await profileApi.getUserCapabilities();
            const capabilityRows = Array.isArray(capRes?.data) ? capRes.data : [];
            const activeRow = capabilityRows.find(
              (row) => row.nonprofit_id === mergedData.nonprofit_id,
            );
            mergedData.capabilities = activeRow?.capabilities || [];
          } catch {
            // Capabilities are non-critical, don't block profile load
          }
        }

        if (mountedRef.current) {
          setProfile(mergedData);
          setProfileLoading(false);

          if (mergedData) {
            identifyUser(targetUid, {
              user_type: mergedData.user_type,
              nonprofit_id: mergedData.nonprofit_id,
              full_name: mergedData.full_name,
            });
          }
        }
        return mergedData;
      } catch (err) {
        console.error('Error fetching profile:', err);
        if (mountedRef.current) {
          setProfile(null);
          setProfileLoading(false);
        }
        return null;
      }
    },
    [userId],
  );

  // Fetch profile when userId changes
  useEffect(() => {
    mountedRef.current = true;

    if (userId) {
      fetchProfile(userId);
    } else {
      setProfile(null);
    }

    return () => {
      mountedRef.current = false;
    };
  }, [userId, fetchProfile]);

  const clearProfile = useCallback(() => {
    setProfile(null);
    setProfileLoading(false);
    // Cache cleanup is handled by AuthContext's SIGNED_OUT handler
  }, []);

  const value: UserProfileContextValue = {
    profile: profile as Record<string, unknown> | null,
    profileLoading,
    fetchProfile: fetchProfile as UserProfileContextValue['fetchProfile'],
    clearProfile,
  };

  return <UserProfileContext.Provider value={value}>{children}</UserProfileContext.Provider>;
};
