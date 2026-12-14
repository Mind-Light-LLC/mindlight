/**
 * Who is calling the MCP server, and which organization they may read.
 *
 * v1 admits ONE kind of caller: an organization API key (`mlk_phil_...`) that
 * carries the `mcp:read` scope, for an organization whose own switch is on.
 * Both are owner-or-admin acts: only an owner or admin can mint that scope
 * (`minimumRoleToMintScopes` in `_shared/philApiAuth.ts`), and only an owner or
 * admin can turn the switch on (`public.nonprofit_agent_access`, phil-ops
 * `agent-access-set`). The switch is off by default, so an organization is
 * reachable only after one of its owners or admins chose to make it so. That is
 * the "off by default, owner or admin enables" decision of 2026-10-06.
 *
 * Signed-in user tokens are refused here on purpose, not forgotten. A user JWT
 * proves membership, not that the organization opted in. An OAuth access token
 * is admitted only when the function runs with MINDLIGHT_MCP_OAUTH=1, and then
 * only through `lib/oauth.ts` (exact audience, a per-client organization grant,
 * and the same switch), passed in here as `resolveOAuth`.
 *
 * THE ORGANIZATION COMES FROM THE KEY ROW, NEVER FROM THE REQUEST. Capability
 * handlers run on the service-role client and trust `ctx.nonprofitId`; a
 * caller-supplied org would turn every one of them into a cross-tenant read.
 *
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  AGENT_ACCESS_UNAVAILABLE_MESSAGE,
  AGENTS_OFF_MESSAGE,
} from '../../_shared/nonprofitAgentAccess.ts';
import {
  hasApiKeyScope,
  MCP_READ_SCOPE,
  type PhilApiKeyCaller,
} from '../../_shared/philApiAuth.ts';
import { loadRecordAccess } from '../../_shared/philV3/access/recordAccess.io.ts';
import type { RecordKind } from '../../_shared/philV3/access/recordKinds.ts';
import type { RelationshipCallerScope } from '../../_shared/philV3/toolPacks/relationshipToolGate.ts';
import { createEgressBudget } from '../../_shared/world-model/registry/egressBudget.ts';
import type {
  CapabilityContext,
  SupabaseClient as RegistrySupabaseClient,
} from '../../_shared/world-model/registry/types.ts';

const KEY_PREFIX = 'mlk_phil_';

export type McpRoleAccess = {
  role?: string | null;
  callerScope?: RelationshipCallerScope;
  capabilities?: readonly string[];
  allowedTabs?: readonly string[] | null;
  deniedRecordKinds?: readonly RecordKind[];
  orgAgentSwitchEnabled?: boolean;
};

export type McpApiKeyCaller = {
  kind: 'api_key';
  keyRowId: string;
  nonprofitId: string;
  scopes: readonly string[];
  /**
   * The owner or admin who minted the key. The agent acts for this person: the
   * audit row and any staged proposal name them, and the key works only while
   * they still hold that role (checked per request by the handler).
   */
  createdBy: string;
} & McpRoleAccess;

/**
 * An OAuth-signed-in agent (MCP-03), admitted through one row of
 * `public.mcp_oauth_grants`. `createdBy` is the person who signed it in and
 * granted it the organization; it carries the same per-request owner-or-admin
 * check as a key's owner.
 */
export type McpOAuthCaller = {
  kind: 'oauth';
  grantId: string;
  clientId: string;
  nonprofitId: string;
  scopes: readonly string[];
  createdBy: string;
} & McpRoleAccess;

export type McpCaller = McpApiKeyCaller | McpOAuthCaller;

/** The credential's id as the audit trail names it. Never Phil's. */
export function callerActorId(caller: McpCaller): string {
  return caller.kind === 'api_key' ? `mcp.key.${caller.keyRowId}` : `mcp.oauth.${caller.grantId}`;
}

/** The rate-limit bucket. Keys keep the bucket name they have always had. */
export function callerRateKey(caller: McpCaller): string {
  return caller.kind === 'api_key' ? `mcp_key:${caller.keyRowId}` : `mcp_oauth:${caller.grantId}`;
}

/** 503 means "could not tell right now", never a refusal the caller earned. */
export type CallerRefusal = { status: 401 | 403 | 503; message: string };

export type CallerResolution =
  { ok: true; caller: McpCaller } | { ok: false; refusal: CallerRefusal };

/** Looks a raw key up by hash. Injected so tests never need a database. */
export type ResolveKey = (rawKey: string) => Promise<PhilApiKeyCaller | null>;

/**
 * Reads the key organization's switch (`readAgentAccess`). Throws when the read
 * fails; a missing row resolves as `enabled: false`. Injected for tests.
 */
export type ReadAgentAccess = (nonprofitId: string) => Promise<{ enabled: boolean }>;

function bearerOf(req: Request): string | null {
  const raw = (req.headers.get('authorization') ?? '').trim();
  const token = raw.replace(/^Bearer\s+/i, '').trim();
  return token.length > 0 && token !== raw ? token : null;
}

/** Admits a bearer that is not an API key as an OAuth token. Present only when OAuth is on. */
export type ResolveOAuth = (token: string) => Promise<CallerResolution>;

export async function resolveMcpCaller(
  req: Request,
  resolveKey: ResolveKey,
  readAgentAccess: ReadAgentAccess,
  resolveOAuth?: ResolveOAuth,
): Promise<CallerResolution> {
  const token = bearerOf(req);
  if (!token) {
    return {
      ok: false,
      refusal: {
        status: 401,
        message: 'Send a Mind Light organization API key as a Bearer token.',
      },
    };
  }
  if (!token.startsWith(KEY_PREFIX)) {
    if (resolveOAuth) return resolveOAuth(token);
    return {
      ok: false,
      refusal: {
        status: 401,
        message:
          'This server accepts Mind Light organization API keys. ' +
          'Signing in with a Mind Light account is not available here yet.',
      },
    };
  }

  let key: PhilApiKeyCaller | null;
  try {
    key = await resolveKey(token);
  } catch {
    return {
      ok: false,
      refusal: { status: 503, message: 'Could not check this API key right now. Please retry.' },
    };
  }
  if (!key) {
    return {
      ok: false,
      refusal: { status: 401, message: 'This API key is not valid or has been revoked.' },
    };
  }
  if (!hasApiKeyScope(key.scopes, MCP_READ_SCOPE)) {
    return {
      ok: false,
      refusal: {
        status: 403,
        message:
          `This API key was not issued for agent access (it lacks ${MCP_READ_SCOPE}). ` +
          'An owner or admin can issue one in Phil Settings, Integrations.',
      },
    };
  }

  if (!key.createdBy) {
    return {
      ok: false,
      refusal: {
        status: 401,
        message:
          'This API key no longer has an owner in the organization. ' +
          'An owner or admin can issue a new one.',
      },
    };
  }

  // The organization's own switch, read for the org on the KEY ROW. Off unless
  // an owner or admin turned it on, and a read that fails is not a yes: it
  // answers 503 and a retry, and no tool is listed or run.
  let enabled = false;
  try {
    enabled = (await readAgentAccess(key.nonprofitId)).enabled === true;
  } catch {
    return { ok: false, refusal: { status: 503, message: AGENT_ACCESS_UNAVAILABLE_MESSAGE } };
  }
  if (!enabled) {
    return { ok: false, refusal: { status: 403, message: AGENTS_OFF_MESSAGE } };
  }

  return {
    ok: true,
    caller: {
      kind: 'api_key',
      keyRowId: key.keyRowId,
      nonprofitId: key.nonprofitId,
      scopes: key.scopes,
      createdBy: key.createdBy,
    },
  };
}

/**
 * The registry context for one request. `callerScope` is fixed at `workspace`
 * (the org's own band; staff capabilities stay unreachable), the egress budget
 * is fresh per request, `actor` names the key or OAuth grant so the audit row
 * says an outside agent did this, not Phil, and `userId` is the person the
 * agent acts for (the key's owner, or the owner or admin who signed it in).
 */
export function buildMcpContext(service: SupabaseClient, caller: McpCaller): CapabilityContext {
  if (
    caller.callerScope === 'donor_portal' ||
    caller.callerScope === 'public' ||
    caller.orgAgentSwitchEnabled === false
  ) {
    return {
      db: service as unknown as RegistrySupabaseClient,
      nonprofitId: null,
      userId: caller.createdBy,
      callerScope: 'public',
      egress: createEgressBudget(),
      actor: { id: callerActorId(caller), type: 'agent' },
    };
  }
  const nonprofitId = caller.nonprofitId.trim();
  if (nonprofitId.length === 0) {
    throw new Error('buildMcpContext requires the organization recorded on the key');
  }
  return {
    db: service as unknown as RegistrySupabaseClient,
    nonprofitId,
    userId: caller.createdBy,
    callerScope: 'workspace',
    egress: createEgressBudget(),
    actor: { id: callerActorId(caller), type: 'agent' },
  };
}

/** Whether the key's owner still holds owner or admin in the key's organization. */
export type OwnerStanding = 'ok' | 'denied' | 'unavailable';

/**
 * Ask whether the person who minted the key may still open the record, as an
 * owner or admin. `requireAdmin` throws when they may not; `unavailableMessage`
 * is the one throw that means "could not tell", which answers 503 and a retry,
 * never a refusal the caller did not earn.
 */
export async function ownerStanding(
  caller: McpCaller,
  requireAdmin: (nonprofitId: string, profileId: string) => Promise<unknown>,
  unavailableMessage: string,
): Promise<OwnerStanding> {
  try {
    await requireAdmin(caller.nonprofitId, caller.createdBy);
    return 'ok';
  } catch (err) {
    return err instanceof Error && err.message === unavailableMessage ? 'unavailable' : 'denied';
  }
}

export async function isDonorProfile(
  service: SupabaseClient,
  userId: string,
): Promise<'yes' | 'no' | 'unavailable'> {
  if (!userId.trim()) return 'no';
  try {
    const { data, error } = await service
      .from('profiles')
      .select('user_type')
      .eq('id', userId)
      .maybeSingle();
    if (error) return 'unavailable';
    return (data as Record<string, unknown> | null)?.user_type === 'donor' ? 'yes' : 'no';
  } catch {
    return 'unavailable';
  }
}

export async function resolveCallerSeatStanding(
  service: SupabaseClient,
  caller: McpCaller,
  requireAdmin: (nonprofitId: string, profileId: string) => Promise<unknown>,
  unavailableMessage: string,
): Promise<{ standing: OwnerStanding; caller: McpCaller }> {
  try {
    if (caller.callerScope === 'donor_portal') {
      if (!caller.createdBy.trim()) return { standing: 'denied', caller };
      const donor = await isDonorProfile(service, caller.createdBy);
      if (donor === 'unavailable') return { standing: 'unavailable', caller };
      return donor === 'yes'
        ? {
            standing: 'ok',
            caller: {
              ...caller,
              role: 'donor',
              callerScope: 'donor_portal',
              capabilities: [],
              allowedTabs: [],
              deniedRecordKinds: ['finance', 'donors', 'volunteers'],
            },
          }
        : { standing: 'denied', caller };
    }
    if (caller.kind === 'api_key' && !caller.role) {
      const standing = await ownerStanding(caller, requireAdmin, unavailableMessage);
      return standing === 'ok'
        ? {
            standing: 'ok',
            caller: { ...caller, role: 'admin', callerScope: 'workspace', deniedRecordKinds: [] },
          }
        : { standing, caller };
    }
    const access = await loadRecordAccess(service, caller.nonprofitId, caller.createdBy);
    if (access.basis === 'unresolved') return { standing: 'unavailable', caller };
    if (access.basis === 'leadership' || access.basis === 'capabilities') {
      const fallbackRole = access.basis === 'leadership' ? 'admin' : 'member';
      const scope =
        access.basis === 'capabilities' && caller.orgAgentSwitchEnabled === false
          ? 'public'
          : 'workspace';
      return {
        standing: 'ok',
        caller: {
          ...caller,
          role: access.role ?? fallbackRole,
          callerScope: scope,
          capabilities: access.capabilities ?? [],
          allowedTabs: access.allowedTabs ?? null,
          deniedRecordKinds: access.denied,
        },
      };
    }
    const donor = await isDonorProfile(service, caller.createdBy);
    if (donor === 'unavailable') return { standing: 'unavailable', caller };
    return donor === 'yes'
      ? {
          standing: 'ok',
          caller: {
            ...caller,
            role: 'donor',
            callerScope: 'donor_portal',
            capabilities: [],
            allowedTabs: [],
            deniedRecordKinds: ['finance', 'donors', 'volunteers'],
          },
        }
      : { standing: 'denied', caller };
  } catch {
    return { standing: 'unavailable', caller };
  }
}
