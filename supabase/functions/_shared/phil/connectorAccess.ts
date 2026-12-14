/**
 * Org-shared connector access helpers (pure, no I/O, no `any`).
 * Every connector action is attributed to the acting Mind Light user, kept
 * separate from the org vault that owns the credential.
 */
import {
  resolveConnectorAccessForRole,
  type ConnectorAccessResolution,
  type ConnectorAuditAttribution,
  type OrgConnectorGrant,
  type PhilStakeholderRole,
} from './dataStandard.ts';

export type { ConnectorAuditAttribution } from './dataStandard.ts';

function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

/**
 * Build the audit attribution for a connector action. The actor is always the
 * Mind Light user; the credential owner is the org when the grant is org scoped.
 */
export function buildConnectorAuditAttribution(
  actorUserId: string,
  orgId: string,
  grant: OrgConnectorGrant,
): ConnectorAuditAttribution {
  const inheritedViaOrgVault = grant.ownershipScope === 'org_scoped';
  return {
    actorUserId: actorUserId.trim(),
    credentialOwnerOrgId: inheritedViaOrgVault ? orgId.trim() : grant.connectedByUserId,
    connectorSlug: normalizeSlug(grant.connectorSlug),
    inheritedViaOrgVault,
  };
}

export type ConnectorActionDecision =
  | { allowed: true; attribution: ConnectorAuditAttribution }
  | { allowed: false; reason: ConnectorAccessResolution['mode'] };

/** Resolve access for a role and, when shared via org, return the audit row to write. */
export function authorizeConnectorAction(
  actorUserId: string,
  orgId: string,
  slug: string,
  role: PhilStakeholderRole,
  grants: readonly OrgConnectorGrant[],
): ConnectorActionDecision {
  const resolution = resolveConnectorAccessForRole(slug, role, grants);
  if (resolution.mode === 'shared_via_org' && resolution.grant) {
    return {
      allowed: true,
      attribution: buildConnectorAuditAttribution(actorUserId, orgId, resolution.grant),
    };
  }
  return { allowed: false, reason: resolution.mode };
}
