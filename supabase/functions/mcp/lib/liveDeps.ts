/**
 * The live dependencies of the Mind Light record pipeline: credential and
 * organization switch, owner standing, rate limit, scoped reads, the 24-hour
 * egress budget, staging, and last-use bookkeeping.
 *
 * Lifted out of `mcp/index.ts` unchanged so a second door (the REST `api`
 * function) runs the SAME pipeline rather than a copy of it. Both doors share
 * one rate-limit bucket per credential and one egress budget per organization.
 *
 * Reads env at module load, like `index.ts` did. Not imported by tests.
 *
 * No `any`. No em dashes.
 */

import { getSupabaseClient } from '../../_shared/domainRouter.ts';
import { readAgentAccess } from '../../_shared/nonprofitAgentAccess.ts';
import {
  MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE,
  requireOperatorAccess,
} from '../../_shared/philEnterprise/membership.ts';
import { recordStagedWorkItem } from '../../_shared/philV3/agent/workItemBridge.ts';
import {
  MCP_STAGE_SCOPE,
  resolvePhilApiKey,
  touchApiKeyLastUsed,
} from '../../_shared/philApiAuth.ts';
import { cachedJwks, verifyOAuthAccessToken } from '../../_shared/mcpOAuthToken.ts';
import { readMcpOAuthGrant, touchMcpOAuthGrant } from '../../_shared/mcpOAuthGrants.ts';
import { checkRateLimitDb } from '../../_shared/security.ts';
import { invoke } from '../../_shared/world-model/registry/resolve.ts';
import { ensureWorldLens } from '../../_shared/world-model/registry/worldLens/boot.ts';
import {
  buildMcpContext,
  callerRateKey,
  ownerStanding,
  resolveCallerSeatStanding,
  resolveMcpCaller,
  type ResolveOAuth,
} from './caller.ts';
import type { McpDeps } from './handler.ts';
import {
  MCP_RESOURCE,
  oauthChallenge,
  protectedResourceMetadata,
  resolveOAuthAccountAccess,
  resolveOAuthCaller,
} from './oauth.ts';
import { invokeWithRollingEgressBudget } from './rollingEgress.ts';
import { createFailSoftActorWakeNotifier, readKeyName, stageProposal } from './stage.ts';

const ALLOWED_ORIGINS = ['https://mindlight.studio', 'https://www.mindlight.studio'] as const;

/** Calls per key per minute. Generous for an agent, small for a scraper. */
export const CALLS_PER_MINUTE = 120;

const OAUTH_ON = Deno.env.get('MINDLIGHT_MCP_OAUTH') === '1';
const OAUTH_STAGE_ON = Deno.env.get('MINDLIGHT_MCP_OAUTH_STAGE') === '1';
const OAUTH_ISSUER = (
  Deno.env.get('MINDLIGHT_MCP_OAUTH_ISSUER') ?? `${Deno.env.get('SUPABASE_URL') ?? ''}/auth/v1`
).replace(/\/+$/, '');
const jwks = cachedJwks(`${OAUTH_ISSUER}/.well-known/jwks.json`);
const notifyActorWake = createFailSoftActorWakeNotifier({
  url: Deno.env.get('MINDLIGHT_ACTOR_WAKE_URL'),
  secret: Deno.env.get('MINDLIGHT_ACTOR_WAKE_SECRET'),
});

export function buildLiveMcpDeps(): McpDeps {
  const service = getSupabaseClient();
  const readAccess = (nonprofitId: string) => readAgentAccess(service, nonprofitId);
  const resolveOAuth: ResolveOAuth | undefined = OAUTH_ON
    ? (token) =>
        resolveOAuthCaller(token, {
          verify: (raw) =>
            verifyOAuthAccessToken(raw, {
              issuer: OAUTH_ISSUER,
              resource: MCP_RESOURCE,
              fetchJwks: jwks,
            }),
          readGrant: (userId, clientId) => readMcpOAuthGrant(service, userId, clientId),
          readAgentAccess: readAccess,
          resolveAccountAccess: (userId, nonprofitId) =>
            resolveOAuthAccountAccess(service, userId, nonprofitId),
          allowStage: OAUTH_STAGE_ON,
        })
    : undefined;
  return {
    disabled: Deno.env.get('MINDLIGHT_MCP_DISABLED') === '1',
    allowedOrigins: ALLOWED_ORIGINS,
    resolveCaller: (request) =>
      resolveMcpCaller(request, (raw) => resolvePhilApiKey(service, raw), readAccess, resolveOAuth),
    verifyOwner: (caller) =>
      ownerStanding(
        caller,
        (nonprofitId, profileId) => requireOperatorAccess(nonprofitId, profileId, 'admin'),
        MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE,
      ),
    resolveStanding: (caller) =>
      resolveCallerSeatStanding(
        service,
        caller,
        (nonprofitId, profileId) => requireOperatorAccess(nonprofitId, profileId, 'admin'),
        MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE,
      ),
    rateLimit: (caller) =>
      checkRateLimitDb(service, callerRateKey(caller), 'mcp', CALLS_PER_MINUTE, 60),
    buildContext: (caller) => buildMcpContext(service, caller),
    // The World Lens verbs read publishers through seams that are empty until
    // wired; idempotent, so every request may ask (worldLens/boot.ts).
    invoke: (name, args, ctx, catalog) => {
      ensureWorldLens(service);
      if (!ctx.nonprofitId && ctx.callerScope === 'public') {
        return invoke(name, args, ctx, catalog);
      }
      return invokeWithRollingEgressBudget(service, name, args, ctx, catalog, invoke);
    },
    stage: (cap, args, ctx, caller, client) =>
      caller.scopes.includes(MCP_STAGE_SCOPE)
        ? stageProposal(cap, args, ctx, caller, client, recordStagedWorkItem, readKeyName, {
            onProposalStaged: notifyActorWake,
          })
        : Promise.resolve({
            ok: false,
            error: 'This agent connection does not hold staging permission.',
          }),
    touch: (caller) =>
      caller.kind === 'api_key'
        ? touchApiKeyLastUsed(service, caller.keyRowId)
        : caller.grantId.startsWith('donor:')
          ? Promise.resolve()
          : touchMcpOAuthGrant(service, caller.grantId),
    oauth: OAUTH_ON
      ? {
          metadata: protectedResourceMetadata({ issuer: OAUTH_ISSUER }),
          challenge: oauthChallenge(),
        }
      : undefined,
  };
}
