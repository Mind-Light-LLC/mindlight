/**
 * Pure, null-safe workspace scope helpers for the multi-stakeholder data
 * orchestration layer (D-2026-12-05a).
 *
 * Consumed by WorkspaceContext, DashboardDoor, and V8DashboardFrame so that a
 * signed-in principal who is not a nonprofit (board, foundation, corporate,
 * donor, beneficiary) still resolves a stable workspace scope. Before this, a
 * null `nonprofitId` meant Phil Island, Memory, and custom workspaces refused
 * to mount at all.
 *
 * The whole layer is dark behind MULTI_STAKEHOLDER_ORCHESTRATION_FLAG and is
 * turned on for the Mind Light test nonprofit and preview accounts first.
 * When the flag is off and no principal membership exists, every helper here
 * reproduces legacy behavior exactly.
 */

export const MULTI_STAKEHOLDER_ORCHESTRATION_FLAG = 'multi_stakeholder_orchestration_v1' as const;

export type MultiStakeholderOrchestrationFlag = typeof MULTI_STAKEHOLDER_ORCHESTRATION_FLAG;

export type WorkspaceScopeKind = 'nonprofit' | 'principal' | 'none';

/** Principal kinds that are not a nonprofit and may enter /dashboard under the flag. */
export const DASHBOARD_STAKEHOLDER_KINDS = [
  'board',
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
] as const;

export type DashboardStakeholderKind = (typeof DASHBOARD_STAKEHOLDER_KINDS)[number];

/** Identity types that reach /dashboard today, with or without the flag. */
export const LEGACY_DASHBOARD_IDENTITY_TYPES = [
  'nonprofit_admin',
  'volunteer',
  'platform_admin',
] as const;

export type LegacyDashboardIdentityType = (typeof LEGACY_DASHBOARD_IDENTITY_TYPES)[number];

type MaybeId = string | null | undefined;

export interface ResolveWorkspaceScopeInput {
  /** The active nonprofit from WorkspaceContext; null for non-nonprofit accounts. */
  nonprofitId?: MaybeId;
  /** The principal the viewer is currently acting as (multi-hat), if any. */
  activePrincipalId?: MaybeId;
  /** The nonprofit a principal is viewing through a bilateral grant, if any. */
  targetNonprofitId?: MaybeId;
}

export interface WorkspaceScope {
  /** Stable key for scope-keyed rows (custom workspaces, card layouts). */
  workspaceScopeId: string | null;
  scopeKind: WorkspaceScopeKind;
  /** The nonprofit record reads should target, or null when acting as a principal. */
  effectiveNonprofitId: string | null;
  /** True whenever any scope exists, so scene overlays never wait on a nonprofit id. */
  canMountSceneOverlays: boolean;
}

export interface DashboardEligibilityInput {
  identityType?: string | null;
  hasActivePrincipalMembership?: boolean | null;
  multiStakeholderFlagEnabled?: boolean | null;
}

/** Trim an id and collapse empty, whitespace, or non-string values to null. */
export function normalizeScopeId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  return trimmed;
}

export function isDashboardStakeholderKind(value: unknown): value is DashboardStakeholderKind {
  return (
    typeof value === 'string' && (DASHBOARD_STAKEHOLDER_KINDS as readonly string[]).includes(value)
  );
}

export function isLegacyDashboardIdentityType(
  value: unknown,
): value is LegacyDashboardIdentityType {
  return (
    typeof value === 'string' &&
    (LEGACY_DASHBOARD_IDENTITY_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Resolve the single workspace scope a view should key on.
 *
 * Precedence:
 * 1. `targetNonprofitId`: a principal viewing a nonprofit through a grant.
 * 2. `nonprofitId`: the legacy active nonprofit (unchanged for every nonprofit user).
 * 3. `activePrincipalId`: a principal acting in its own workspace.
 * 4. nothing: scope `none`, and overlays do not mount.
 */
export function resolveWorkspaceScope(
  input: ResolveWorkspaceScopeInput | null | undefined,
): WorkspaceScope {
  const targetNonprofitId = normalizeScopeId(input?.targetNonprofitId);
  const nonprofitId = normalizeScopeId(input?.nonprofitId);
  const activePrincipalId = normalizeScopeId(input?.activePrincipalId);

  const effectiveNonprofitId = targetNonprofitId ?? nonprofitId;
  if (effectiveNonprofitId) {
    return {
      workspaceScopeId: effectiveNonprofitId,
      scopeKind: 'nonprofit',
      effectiveNonprofitId,
      canMountSceneOverlays: true,
    };
  }

  if (activePrincipalId) {
    return {
      workspaceScopeId: activePrincipalId,
      scopeKind: 'principal',
      effectiveNonprofitId: null,
      canMountSceneOverlays: true,
    };
  }

  return {
    workspaceScopeId: null,
    scopeKind: 'none',
    effectiveNonprofitId: null,
    canMountSceneOverlays: false,
  };
}

/**
 * Whether an identity may enter /dashboard.
 *
 * - Legacy identity types (`nonprofit_admin`, `volunteer`, `platform_admin`)
 *   stay eligible exactly as before, regardless of the flag.
 * - Stakeholder principals (`board`, `foundation`, `corporate`, `donor`,
 *   `beneficiary`) become eligible only when the orchestration flag is on or
 *   the identity holds an active principal membership.
 * - Everything else (unknown, pending, missing) stays ineligible, so with the
 *   flag off and no membership the legacy outcome is unchanged.
 */
export function isDashboardEligibleStakeholder(
  input: DashboardEligibilityInput | null | undefined,
): boolean {
  const identityType = normalizeScopeId(input?.identityType);
  if (!identityType) return false;
  if (isLegacyDashboardIdentityType(identityType)) return true;
  if (!isDashboardStakeholderKind(identityType)) return false;
  return (
    input?.multiStakeholderFlagEnabled === true || input?.hasActivePrincipalMembership === true
  );
}
