/**
 * `mcp`: the Mind Light record, served to an organization's own agents over
 * the Model Context Protocol. See docs/engineering/MCP_SERVER.md.
 *
 * Thin by design: the wiring lives here, the logic in `lib/`, and the tests
 * import `lib/` only, because loading this file starts `Deno.serve`.
 *
 * `MINDLIGHT_MCP_DISABLED=1` switches the endpoint off without a deploy. Each
 * organization is also off until an owner or admin turns it on
 * (`public.nonprofit_agent_access`, read in `lib/caller.ts`).
 *
 * `MINDLIGHT_MCP_OAUTH=1` turns on OAuth sign-in (MCP-03, `lib/oauth.ts`). It is
 * OFF by default and stays off until the Wave 3 GoTrue audience-isolation launch
 * gate in docs/engineering/MCP_OAUTH_DESIGN.md is completed.
 */

import { withSentryEdge } from '../_shared/sentryEdge.ts';
import { handleMcpRequest } from './lib/handler.ts';
import { buildLiveMcpDeps } from './lib/liveDeps.ts';

function handler(req: Request): Promise<Response> {
  return handleMcpRequest(req, buildLiveMcpDeps());
}

Deno.serve(withSentryEdge('mcp', handler));
