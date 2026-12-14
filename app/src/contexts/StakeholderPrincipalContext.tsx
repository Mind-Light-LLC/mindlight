import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api } from '@api/client';
import {
  listBilateralGrantsForPrincipal,
  listMyPrincipalMemberships,
  switchDefaultPrincipalMembership,
  type BilateralWorkspaceGrant,
  type PrincipalMembership,
  type StakeholderPrincipal,
  type StakeholderPrincipalKind,
  type StakeholderRoleTier,
} from '@api/domains/stakeholderPrincipals';

/**
 * Multi-hat stakeholder principal context (Cell 1, D-2026-12-05a, dark behind
 * multi_stakeholder_orchestration_v1). Tells the shell which hat the signed-in person is
 * wearing and which record scope that hat reaches.
 *
 * `workspaceScopeId = targetNonprofitId ?? activePrincipal?.id ?? null`: a board member,
 * funder, corporate partner, donor or pass holder without a nonprofit still gets a stable
 * scope id, so components never dereference a null `nonprofit.id`. Outside the provider,
 * or with `enabled = false`, the hook returns an inert, null-safe value.
 */

export const STAKEHOLDER_PRINCIPAL_KIND_EVENT = 'ml-stakeholder-principal-kind' as const;

/** Stakeholder hats that stay accessible on phones (<768px) without the desktop-only gate. */
export const MOBILE_EXEMPT_STAKEHOLDER_KINDS: readonly StakeholderPrincipalKind[] = [
  'donor',
  'board',
  'beneficiary',
] as const;

export function isMobileExemptStakeholderKind(
  kind: StakeholderPrincipalKind | null | undefined,
): boolean {
  return Boolean(kind && MOBILE_EXEMPT_STAKEHOLDER_KINDS.includes(kind));
}

export interface StakeholderPrincipalContextValue {
  memberships: PrincipalMembership[];
  activeMembership: PrincipalMembership | null;
  activePrincipal: StakeholderPrincipal | null;
  principalKind: StakeholderPrincipalKind | null;
  activeRoleTier: StakeholderRoleTier | null;
  /** Live grants the active principal holds from nonprofits. */
  activeGrants: BilateralWorkspaceGrant[];
  targetNonprofitId: string | null;
  workspaceScopeId: string | null;
  grantedScopes: string[];
  switchPrincipal: (membershipId: string) => Promise<boolean>;
  selectTargetNonprofit: (nonprofitId: string | null) => void;
  refreshMemberships: () => Promise<void>;
  isLoading: boolean;
  error: Error | null;
}

const noopAsyncFalse = async (): Promise<boolean> => false;
const noopAsync = async (): Promise<void> => undefined;

export const INERT_STAKEHOLDER_PRINCIPAL: StakeholderPrincipalContextValue = Object.freeze({
  memberships: [],
  activeMembership: null,
  activePrincipal: null,
  principalKind: null,
  activeRoleTier: null,
  activeGrants: [],
  targetNonprofitId: null,
  workspaceScopeId: null,
  grantedScopes: [],
  switchPrincipal: noopAsyncFalse,
  selectTargetNonprofit: () => undefined,
  refreshMemberships: noopAsync,
  isLoading: false,
  error: null,
});

const StakeholderPrincipalContext = createContext<StakeholderPrincipalContextValue | null>(null);

/** Default hat first, else the first active hat. */
export function pickActiveMembership(
  memberships: PrincipalMembership[],
  preferredId: string | null,
): PrincipalMembership | null {
  if (preferredId) {
    const preferred = memberships.find((m) => m.id === preferredId);
    if (preferred) return preferred;
  }
  return memberships.find((m) => m.isDefault) ?? memberships[0] ?? null;
}

function isLiveGrant(grant: BilateralWorkspaceGrant, now: number): boolean {
  if (grant.status !== 'active') return false;
  return !grant.expiresAt || Date.parse(grant.expiresAt) > now;
}

export interface StakeholderScope {
  targetNonprofitId: string | null;
  workspaceScopeId: string | null;
  grantedScopes: string[];
}

/**
 * Pure scope derivation. A principal linked to a nonprofit targets that nonprofit. Any other
 * principal targets the selected grantor (or its first live grant), and its scopes are the
 * union of live grants from that grantor. No grant means no target, and the principal id is
 * the scope.
 */
export function deriveStakeholderScope(
  principal: StakeholderPrincipal | null,
  grants: BilateralWorkspaceGrant[],
  selectedNonprofitId: string | null,
  now: number = Date.now(),
): StakeholderScope {
  if (!principal) return { targetNonprofitId: null, workspaceScopeId: null, grantedScopes: [] };
  const live = grants.filter((g) => g.granteePrincipalId === principal.id && isLiveGrant(g, now));
  let target: string | null = principal.linkedNonprofitId ?? null;
  if (!target) {
    const selected = live.find((g) => g.grantorNonprofitId === selectedNonprofitId);
    target = selected?.grantorNonprofitId ?? live[0]?.grantorNonprofitId ?? null;
  }
  const scopes = new Set<string>();
  for (const grant of live) {
    if (grant.grantorNonprofitId === target) grant.grantedScopes.forEach((s) => scopes.add(s));
  }
  return {
    targetNonprofitId: target,
    workspaceScopeId: target ?? principal.id ?? null,
    grantedScopes: [...scopes].sort(),
  };
}

export interface StakeholderPrincipalProviderProps {
  children: ReactNode;
  /** Pass the multi_stakeholder_orchestration_v1 flag; false keeps everything inert. */
  enabled?: boolean;
  /** Signed-in user id; a change reloads memberships, and null clears the active hat. */
  userId?: string | null;
}

export function StakeholderPrincipalProvider({
  children,
  enabled = true,
  userId,
}: StakeholderPrincipalProviderProps) {
  const isActive = enabled && userId !== null && userId !== '';
  const [memberships, setMemberships] = useState<PrincipalMembership[]>([]);
  const [preferredId, setPreferredId] = useState<string | null>(null);
  const [grants, setGrants] = useState<BilateralWorkspaceGrant[]>([]);
  const [selectedNonprofitId, setSelectedNonprofitId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isActive);
  const [error, setError] = useState<Error | null>(null);
  const loadSeq = useRef(0);
  const grantSeq = useRef(0);

  const refreshMemberships = useCallback(async (): Promise<void> => {
    if (!isActive) return;
    const seq = ++loadSeq.current;
    setIsLoading(true);
    const result = await listMyPrincipalMemberships();
    if (seq !== loadSeq.current) return;
    setMemberships(result.data);
    setError(result.error);
    setIsLoading(false);
  }, [isActive]);

  useEffect(() => {
    if (!isActive) {
      loadSeq.current += 1;
      setMemberships([]);
      setPreferredId(null);
      setGrants([]);
      setSelectedNonprofitId(null);
      setIsLoading(false);
      setError(null);
      return;
    }
    void refreshMemberships();
  }, [isActive, userId, refreshMemberships]);

  const activeMembership = useMemo(
    () => (isActive ? pickActiveMembership(memberships, preferredId) : null),
    [isActive, memberships, preferredId],
  );
  const activePrincipal = activeMembership?.principal ?? null;
  const activePrincipalId = isActive ? (activePrincipal?.id ?? null) : null;
  const resolvedPrincipalKind = isActive ? (activePrincipal?.principalKind ?? null) : null;
  const needsGrants = Boolean(activePrincipalId) && !activePrincipal?.linkedNonprofitId;

  useEffect(() => {
    api.setPrincipalContext(activePrincipalId, resolvedPrincipalKind);
    return () => {
      api.setPrincipalContext(null, null);
    };
  }, [activePrincipalId, resolvedPrincipalKind]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.dispatchEvent(
      new CustomEvent<{ principalKind: StakeholderPrincipalKind | null }>(
        STAKEHOLDER_PRINCIPAL_KIND_EVENT,
        { detail: { principalKind: resolvedPrincipalKind } },
      ),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent<{ principalKind: StakeholderPrincipalKind | null }>(
          STAKEHOLDER_PRINCIPAL_KIND_EVENT,
          { detail: { principalKind: null } },
        ),
      );
    };
  }, [resolvedPrincipalKind]);

  useEffect(() => {
    const seq = ++grantSeq.current;
    if (!isActive || !needsGrants || !activePrincipalId) {
      setGrants([]);
      return;
    }
    void listBilateralGrantsForPrincipal(activePrincipalId).then((result) => {
      if (seq !== grantSeq.current) return;
      setGrants(result.data);
      if (result.error) setError(result.error);
    });
  }, [isActive, needsGrants, activePrincipalId]);

  const switchPrincipal = useCallback(
    async (membershipId: string): Promise<boolean> => {
      if (!isActive || !memberships.some((m) => m.id === membershipId)) return false;
      const previous = preferredId;
      setPreferredId(membershipId);
      setSelectedNonprofitId(null);
      const result = await switchDefaultPrincipalMembership(membershipId);
      if (result.error || !result.data) {
        setPreferredId(previous);
        setError(result.error ?? new Error('Could not switch your workspace'));
        return false;
      }
      setMemberships((rows) => rows.map((m) => ({ ...m, isDefault: m.id === membershipId })));
      setError(null);
      return true;
    },
    [isActive, memberships, preferredId],
  );

  const scope = useMemo(
    () => deriveStakeholderScope(activePrincipal, grants, selectedNonprofitId),
    [activePrincipal, grants, selectedNonprofitId],
  );

  const value = useMemo<StakeholderPrincipalContextValue>(() => {
    if (!isActive) return INERT_STAKEHOLDER_PRINCIPAL;
    return {
      memberships,
      activeMembership,
      activePrincipal,
      principalKind: activePrincipal?.principalKind ?? null,
      activeRoleTier: activeMembership?.roleTier ?? null,
      activeGrants: grants,
      targetNonprofitId: scope.targetNonprofitId,
      workspaceScopeId: scope.workspaceScopeId,
      grantedScopes: scope.grantedScopes,
      switchPrincipal,
      selectTargetNonprofit: setSelectedNonprofitId,
      refreshMemberships,
      isLoading,
      error,
    };
  }, [
    isActive,
    memberships,
    activeMembership,
    activePrincipal,
    grants,
    scope,
    switchPrincipal,
    refreshMemberships,
    isLoading,
    error,
  ]);

  return (
    <StakeholderPrincipalContext.Provider value={value}>
      {children}
    </StakeholderPrincipalContext.Provider>
  );
}

export function StakeholderPrincipalOverrideProvider({
  value,
  children,
}: {
  value: StakeholderPrincipalContextValue;
  children: ReactNode;
}) {
  return (
    <StakeholderPrincipalContext.Provider value={value}>
      {children}
    </StakeholderPrincipalContext.Provider>
  );
}

/** Null-safe everywhere: outside the provider it returns the inert value instead of throwing. */
export function useStakeholderPrincipal(): StakeholderPrincipalContextValue {
  return useContext(StakeholderPrincipalContext) ?? INERT_STAKEHOLDER_PRINCIPAL;
}
