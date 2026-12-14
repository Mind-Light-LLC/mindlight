/**
 * OAuth sign-in for outside agents, the resource-server half (MCP-03-1).
 *
 * OFF unless the function runs with MINDLIGHT_MCP_OAUTH=1. Until then the
 * server behaves exactly as before: organization API keys only, and a signed-in
 * user token is refused. Turning it on is gated by the proof in
 * docs/engineering/MCP_OAUTH_DESIGN.md, not by this code.
 *
 * What it adds when on:
 *   1. OAuth Protected Resource Metadata (RFC 9728) on GET, naming the
 *      canonical resource and the Supabase Auth issuer, so a connector in
 *      claude.ai or ChatGPT can discover where to sign in.
 *   2. A `401` challenge that carries `resource_metadata`, which is how an MCP
 *      client learns to start that sign-in.
 *   3. `resolveOAuthCaller`: a token is admitted only when its signature,
 *      issuer, expiry and EXACT audience hold (`_shared/mcpOAuthToken.ts`),
 *      an unrevoked grant exists for its user and OAuth client
 *      (`public.mcp_oauth_grants`), and that grant's organization has its
 *      outside-agent switch on. The organization comes from the GRANT ROW.
 *      The handler then re-checks, on every request, that the person is still
 *      an owner or admin, exactly as it does for a key's owner.
 *
 * READS ONLY in this cell, whatever the grant says. Staging over OAuth needs a
 * proposer the Tasks surface can name (today it names keys only), so an OAuth
 * caller carries `mcp:read` and never `mcp:stage` until that lands.
 *
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  AGENT_ACCESS_UNAVAILABLE_MESSAGE,
  AGENTS_OFF_MESSAGE,
} from '../../_shared/nonprofitAgentAccess.ts';
import { MCP_READ_SCOPE, MCP_STAGE_SCOPE } from '../../_shared/philApiAuth.ts';
import type { OAuthTokenResult } from '../../_shared/mcpOAuthToken.ts';
import type { McpOAuthGrant } from '../../_shared/mcpOAuthGrants.ts';
import { loadRecordAccess } from '../../_shared/philV3/access/recordAccess.io.ts';
import { getRelationshipRoleTier } from '../../_shared/philV3/toolPacks/relationshipToolGate.ts';
import {
  type CallerResolution,
  isDonorProfile,
  type McpRoleAccess,
  type ReadAgentAccess,
} from './caller.ts';

/**
 * The one public address, decided 2026-10-06, and therefore the OAuth resource
 * and token audience. It must not change when the server moves.
 */
export const MCP_RESOURCE = 'https://mindlight.studio/mcp';

/** Where RFC 9728 puts the metadata for MCP_RESOURCE (path-suffixed form). */
export const MCP_RESOURCE_METADATA_URL =
  'https://mindlight.studio/.well-known/oauth-protected-resource/mcp';

const METADATA_PATH = /\/\.well-known\/oauth-protected-resource(\/mcp)?\/?$/;

export type OAuthServing = {
  /** The Supabase Auth issuer, e.g. `https://<project>.supabase.co/auth/v1`. */
  issuer: string;
};

/** True for a GET of the protected-resource metadata, however the proxy forwarded the path. */
export function isMetadataRequest(req: Request): boolean {
  if (req.method !== 'GET') return false;
  try {
    return METADATA_PATH.test(new URL(req.url).pathname);
  } catch {
    return false;
  }
}

export function protectedResourceMetadata(serving: OAuthServing): Record<string, unknown> {
  return {
    resource: MCP_RESOURCE,
    authorization_servers: [serving.issuer],
    bearer_methods_supported: ['header'],
    resource_name: 'Mind Light',
  };
}

/** The `WWW-Authenticate` value for a 401 while OAuth is on. */
export function oauthChallenge(): string {
  return `Bearer realm="mindlight", resource_metadata="${MCP_RESOURCE_METADATA_URL}"`;
}

export type OAuthAccountAccess =
  | ({ kind: 'workspace_member' | 'volunteer'; role: string } & McpRoleAccess)
  | { kind: 'donor'; anchorNonprofitId: string }
  | { kind: 'none' };

export async function resolveOAuthAccountAccess(
  service: SupabaseClient,
  userId: string,
  nonprofitId: string | null,
): Promise<OAuthAccountAccess> {
  if (nonprofitId?.trim()) {
    const access = await loadRecordAccess(service, nonprofitId, userId);
    if (access.basis === 'unresolved') throw new Error('Could not verify workspace membership.');
    if (access.basis === 'leadership' || access.basis === 'capabilities') {
      const role = access.role ?? (access.basis === 'leadership' ? 'admin' : 'member');
      const kind =
        access.basis === 'capabilities' && getRelationshipRoleTier(role) >= 5
          ? 'volunteer'
          : 'workspace_member';
      return {
        kind,
        role,
        capabilities: access.capabilities ?? [],
        allowedTabs: access.allowedTabs ?? null,
        deniedRecordKinds: access.denied,
      };
    }
  }
  const donor = await isDonorProfile(service, userId);
  if (donor === 'unavailable') throw new Error('Could not verify Mind Light profile.');
  return donor === 'yes'
    ? { kind: 'donor', anchorNonprofitId: nonprofitId?.trim() ?? '' }
    : { kind: 'none' };
}

export type OAuthCallerDeps = {
  verify: (token: string) => Promise<OAuthTokenResult>;
  /** The live grant for (user, client), or null. Throws when the read fails. */
  readGrant: (userId: string, clientId: string) => Promise<McpOAuthGrant | null>;
  readAgentAccess: ReadAgentAccess;
  resolveAccountAccess?: (
    userId: string,
    nonprofitId: string | null,
  ) => Promise<OAuthAccountAccess>;
  /**
   * When true, a workspace grant with `access === 'read_stage'` also carries
   * `mcp:stage` so external coding/computer agents can stage governed proposals.
   * Defaults to false so read-only OAuth stays the default until opted in.
   */
  allowStage?: boolean;
};

const NO_ORG_MSG =
  'No organization is connected to this agent. An owner or admin connects one when they sign the agent in to Mind Light.';
const DONOR_PORTAL_ACCESS: McpRoleAccess = {
  role: 'donor',
  callerScope: 'donor_portal',
  capabilities: [],
  allowedTabs: [],
  deniedRecordKinds: ['finance', 'donors', 'volunteers'],
};
const refuse = (status: 401 | 403 | 503, message: string): CallerResolution => ({
  ok: false,
  refusal: { status, message },
});
const okCaller = (
  g: {
    grantId: string;
    clientId: string;
    nonprofitId: string;
    createdBy: string;
    scopes?: readonly string[];
  },
  extra?: McpRoleAccess,
): CallerResolution => ({
  ok: true,
  caller: {
    kind: 'oauth',
    grantId: g.grantId,
    clientId: g.clientId,
    nonprofitId: g.nonprofitId,
    scopes: g.scopes ?? [MCP_READ_SCOPE],
    createdBy: g.createdBy,
    ...(extra ?? {}),
  },
});

export async function resolveOAuthCaller(
  token: string,
  deps: OAuthCallerDeps,
): Promise<CallerResolution> {
  let verified: OAuthTokenResult;
  try {
    verified = await deps.verify(token);
  } catch {
    return refuse(503, 'Could not check this sign-in right now. Please retry.');
  }
  if (!verified.ok) {
    return verified.reason === 'jwks_unavailable'
      ? refuse(503, 'Could not check this sign-in right now. Please retry.')
      : refuse(401, 'This sign-in is not valid for the Mind Light MCP server. Sign in again.');
  }
  const userId = verified.token.userId.trim();
  const clientId = verified.token.clientId.trim();
  if (userId.length === 0 || clientId.length === 0) {
    return refuse(401, 'This sign-in is not valid for the Mind Light MCP server. Sign in again.');
  }

  let grant: McpOAuthGrant | null;
  try {
    grant = await deps.readGrant(userId, clientId);
  } catch {
    return refuse(503, 'Could not confirm which organization this agent may read. Please retry.');
  }
  if (!grant) {
    if (!deps.resolveAccountAccess) return refuse(403, NO_ORG_MSG);
    let account: OAuthAccountAccess;
    try {
      account = await deps.resolveAccountAccess(userId, null);
    } catch {
      return refuse(503, 'Could not confirm your Mind Light account right now. Please retry.');
    }
    return account.kind === 'donor'
      ? okCaller(
          {
            grantId: `donor:${userId}:${clientId}`,
            clientId,
            nonprofitId: account.anchorNonprofitId,
            createdBy: userId,
          },
          DONOR_PORTAL_ACCESS,
        )
      : refuse(403, NO_ORG_MSG);
  }

  const grantNonprofitId = grant.nonprofitId.trim();
  if (grant.grantId.trim().length === 0 || grantNonprofitId.length === 0) {
    return refuse(403, NO_ORG_MSG);
  }

  const grantScopes =
    deps.allowStage === true && grant.access === 'read_stage'
      ? [MCP_READ_SCOPE, MCP_STAGE_SCOPE]
      : [MCP_READ_SCOPE];
  const base = {
    grantId: grant.grantId,
    clientId,
    nonprofitId: grantNonprofitId,
    createdBy: userId,
    scopes: grantScopes,
  };
  let account: OAuthAccountAccess | null = null;
  if (deps.resolveAccountAccess) {
    try {
      account = await deps.resolveAccountAccess(userId, grantNonprofitId);
    } catch {
      return refuse(503, 'Could not confirm your Mind Light seat right now. Please retry.');
    }
    if (account.kind === 'donor') {
      return okCaller({ ...base, scopes: [MCP_READ_SCOPE] }, DONOR_PORTAL_ACCESS);
    }
    if (account.kind === 'none') {
      return refuse(
        403,
        'Your Mind Light account does not hold an active seat in this organization.',
      );
    }
  }

  let enabled = false;
  try {
    enabled = (await deps.readAgentAccess(grantNonprofitId)).enabled === true;
  } catch {
    return refuse(503, AGENT_ACCESS_UNAVAILABLE_MESSAGE);
  }
  if (account?.kind === 'volunteer') {
    const { kind: _k, ...seat } = account;
    return okCaller(
      { ...base, scopes: [MCP_READ_SCOPE] },
      {
        ...seat,
        callerScope: enabled ? 'workspace' : 'public',
        orgAgentSwitchEnabled: enabled,
      },
    );
  }
  if (!enabled) return refuse(403, AGENTS_OFF_MESSAGE);
  if (!account) return okCaller(base);
  const { kind: _k, ...seat } = account;
  return okCaller(base, { ...seat, callerScope: 'workspace' });
}
