/**
 * `api`: the Mind Light record over REST, at api.mindlight.studio/v1 and
 * mindlight.studio/api/v1.
 *
 * A second door onto the pipeline the `mcp` function runs: same keys, same
 * per-organization switch, same rate-limit bucket and egress budget, same
 * audit rows. See `lib/handler.ts` for why there is only one pipeline. Adds a
 * plan gate (Plus and Pro, `lib/planGate.ts`) and a per-call request log
 * (`lib/requestLog.ts`, table public.api_request_log).
 *
 * Dark: answers 404 not-enabled unless MINDLIGHT_REST_API=1. The MCP kill
 * switch (MINDLIGHT_MCP_DISABLED=1) stops this door too, because the pipeline
 * it runs answers 503.
 *
 * Thin by design: tests import `lib/` only, because loading this file starts
 * `Deno.serve`.
 */

import { getSupabaseClient } from '../_shared/domainRouter.ts';
import { withSentryEdge } from '../_shared/sentryEdge.ts';
import { buildLiveMcpDeps, CALLS_PER_MINUTE } from '../mcp/lib/liveDeps.ts';
import { handleRestRequest } from './lib/handler.ts';
import { handleImessageRichCardRequest } from './lib/imessageRichCard.ts';
import { withPlanGate } from './lib/planGate.ts';
import { handlePublicPassDoorRequest } from './lib/publicPassDoor.ts';
import { createRequestLogger } from './lib/requestLog.ts';
import { pathUnderV1 } from './lib/routes.ts';
import { handleSlackDoorRequest } from './lib/slackDoor.ts';

const ENABLED = Deno.env.get('MINDLIGHT_REST_API') === '1';

function newRequestId(): string {
  return `req_${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`;
}

async function readPlanType(nonprofitId: string): Promise<string | null> {
  const { data, error } = await getSupabaseClient()
    .from('nonprofits')
    .select('plan_type')
    .eq('id', nonprofitId)
    .maybeSingle();
  if (error) throw new Error('plan read failed');
  const plan = (data as { plan_type?: unknown } | null)?.plan_type;
  return typeof plan === 'string' ? plan : null;
}

const log = createRequestLogger(async (row) => {
  const { error } = await getSupabaseClient().from('api_request_log').insert(row);
  return { error };
});

async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const v1Path = pathUnderV1(url.pathname);
  if (v1Path) {
    const richCard = await handleImessageRichCardRequest(req, v1Path, url);
    if (richCard) return richCard;
    const publicPass = await handlePublicPassDoorRequest(req, v1Path, {
      createServiceClient: () => getSupabaseClient(),
      signingSecret: () =>
        Deno.env.get('WALLET_PASS_SIGNING_SECRET') ??
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
        'mindlight-dev-pass-secret',
    });
    if (publicPass) return publicPass;
    const slackResp = await handleSlackDoorRequest(req, v1Path, url, {
      createServiceClient: () => getSupabaseClient(),
      signingSecret: () => Deno.env.get('SLACK_SIGNING_SECRET') ?? '',
      oauthStateSecret: () =>
        Deno.env.get('SLACK_OAUTH_STATE_SECRET') ??
        Deno.env.get('SLACK_SIGNING_SECRET') ??
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
        '',
    });
    if (slackResp) return slackResp;
  }

  return handleRestRequest(req, {
    enabled: ENABLED,
    pipeline: () => withPlanGate(buildLiveMcpDeps(), readPlanType),
    callsPerMinute: CALLS_PER_MINUTE,
    newRequestId,
    now: () => performance.now(),
    log,
  });
}

Deno.serve(withSentryEdge('api', handler));
