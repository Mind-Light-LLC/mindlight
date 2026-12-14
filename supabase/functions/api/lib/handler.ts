/**
 * The `api` request handler: the Mind Light record over plain REST.
 *
 * The security argument is that there is only one pipeline. Each REST request
 * is translated into the one JSON-RPC message the `mcp` handler would take
 * (`tools/call` for a route, `tools/list` for `/me`) and run through
 * `handleMcpRequest` with the SAME live dependencies. Credential, the
 * organization's switch, owner standing, rate limit (one shared bucket per
 * credential), scoped read guard, egress budget, staging and audit rows all
 * happen there, unchanged. This file only adds routing, argument typing, the
 * REST envelope, RFC 9457 errors, rate-limit headers and a request log line.
 *
 * Dark by default: `enabled` is false unless MINDLIGHT_REST_API=1, and then
 * every route answers 404 not-enabled before anything is parsed.
 *
 * No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityContext,
  CapabilityResult,
} from '../../_shared/world-model/registry/types.ts';
import type { McpCaller } from '../../mcp/lib/caller.ts';
import { handleMcpRequest, type McpDeps, type RateLimitDecision } from '../../mcp/lib/handler.ts';
import { REASON_ARG, stageTools } from '../../mcp/lib/stage.ts';
import { buildArgs } from './args.ts';
import {
  API_VERSION,
  countRows,
  isRecord,
  jsonResponse,
  translatePipelineResponse,
} from './envelope.ts';
import { problem } from './problem.ts';
import { matchRoute, ME_ROUTE, pathUnderV1, PROPOSE_ROUTE, REST_ROUTES } from './routes.ts';

const MAX_BODY_BYTES = 256 * 1024;

/** One line per request, for the customer's usage page and our health board. */
export type RequestLogEntry = {
  requestId: string;
  method: string;
  /** The route pattern, never the raw path (path parameters stay out of the log). */
  route: string | null;
  capability: string | null;
  status: number;
  latencyMs: number;
  rowsReturned: number | null;
  nonprofitId: string | null;
  credentialKind: 'api_key' | 'oauth' | null;
  /** The key row id or OAuth grant id. Never the secret. */
  credentialId: string | null;
};

export type RestDeps = {
  /** True only when MINDLIGHT_REST_API=1. */
  enabled: boolean;
  /** Builds the live MCP pipeline dependencies, used unchanged. Not called while disabled. */
  pipeline: () => McpDeps;
  /** Calls per minute per credential, for the RateLimit-Limit header. */
  callsPerMinute: number;
  newRequestId: () => string;
  now: () => number;
  /** Records one request. Must not throw into the request. */
  log: (entry: RequestLogEntry) => Promise<void> | void;
};

type Observed = {
  caller: McpCaller | null;
  rate: RateLimitDecision | null;
  result: CapabilityResult | null;
};

/** The pipeline deps, wrapped only to observe the caller, the rate decision and the result. */
function observe(pipeline: McpDeps, seen: Observed): McpDeps {
  const standing = pipeline.resolveStanding;
  const keep = (r: CapabilityResult) => {
    seen.result = r;
    return r;
  };
  return {
    ...pipeline,
    resolveCaller: async (req) => {
      const res = await pipeline.resolveCaller(req);
      if (res.ok) seen.caller = res.caller;
      return res;
    },
    resolveStanding: standing
      ? async (caller: McpCaller) => {
          const res = await standing(caller);
          seen.caller = res.caller;
          return res;
        }
      : undefined,
    rateLimit: async (caller) => {
      seen.rate = await pipeline.rateLimit(caller);
      return seen.rate;
    },
    invoke: async (
      name: string,
      args: Record<string, unknown>,
      ctx: CapabilityContext,
      catalog: readonly Capability[],
    ) => keep(await pipeline.invoke(name, args, ctx, catalog)),
    stage: async (cap, args, ctx, caller, client) =>
      keep(await pipeline.stage(cap, args, ctx, caller, client)),
  };
}

function rateHeaders(limit: number, rate: RateLimitDecision | null): Record<string, string> {
  if (!rate) return {};
  const resetMs = rate.resetAt instanceof Date ? rate.resetAt.getTime() : Number(rate.resetAt);
  return {
    'ratelimit-limit': String(limit),
    'ratelimit-remaining': String(Math.max(0, rate.remaining)),
    'ratelimit-reset': String(Math.max(0, Math.ceil((resetMs - Date.now()) / 1000))),
  };
}

type Plan =
  | { ok: true; message: Record<string, unknown>; capability: string | null; route: string }
  | { ok: false; response: Response; route: string | null };

async function plan(req: Request, url: URL, requestId: string): Promise<Plan> {
  const path = pathUnderV1(url.pathname);
  if (path === null) {
    return {
      ok: false,
      route: null,
      response: problem('not-found', 404, 'No such route.', requestId),
    };
  }
  const match = matchRoute(req.method, path);
  if (match.kind === 'not_found') {
    return {
      ok: false,
      route: null,
      response: problem('not-found', 404, `No route ${path}.`, requestId),
    };
  }
  if (match.kind === 'method_not_allowed') {
    const allow = match.allow.join(', ');
    return {
      ok: false,
      route: path,
      response: problem('method-not-allowed', 405, `Use ${allow}.`, requestId, { allow }),
    };
  }
  const { route, pathParams } = match;
  const label = `${route.method} ${route.path}`;
  const bad = (detail: string): Plan => ({
    ok: false,
    route: label,
    response: problem('bad-request', 400, detail, requestId),
  });

  if (route.capability === ME_ROUTE) {
    let hasQueryParams = false;
    url.searchParams.forEach(() => {
      hasQueryParams = true;
    });
    if (hasQueryParams) return bad('/me takes no query parameters.');
    return { ok: true, route: label, capability: null, message: { method: 'tools/list' } };
  }

  if (route.capability === PROPOSE_ROUTE) {
    const text = await req.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return {
        ok: false,
        route: label,
        response: problem('payload-too-large', 413, 'Keep the body under 256 KB.', requestId),
      };
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return bad('The body must be JSON.');
    }
    if (!isRecord(body)) return bad('The body must be a JSON object.');
    const { capability, arguments: args, reason } = body;
    if (typeof capability !== 'string' || !stageTools().capabilities.has(capability)) {
      return bad('capability must name a change Mind Light can stage for approval.');
    }
    if (args !== undefined && !isRecord(args)) return bad('arguments must be an object.');
    if (typeof reason !== 'string' || reason.trim().length === 0) {
      return bad('reason is required: one or two sentences the approver will read first.');
    }
    return {
      ok: true,
      route: label,
      capability,
      message: {
        method: 'tools/call',
        params: { name: capability, arguments: { ...(args ?? {}), [REASON_ARG]: reason } },
      },
    };
  }

  const built = buildArgs(route, pathParams, url.searchParams);
  if (!built.ok) return bad(built.detail);
  return {
    ok: true,
    route: label,
    capability: route.capability,
    message: { method: 'tools/call', params: { name: route.capability, arguments: built.args } },
  };
}

export async function handleRestRequest(req: Request, deps: RestDeps): Promise<Response> {
  const started = deps.now();
  const requestId = deps.newRequestId();
  if (!deps.enabled) {
    return problem('not-enabled', 404, 'The Mind Light REST API is not switched on.', requestId);
  }
  const url = new URL(req.url);
  const seen: Observed = { caller: null, rate: null, result: null };
  let route: string | null = null;
  let capability: string | null = null;

  const finish = async (res: Response, rows: number | null): Promise<Response> => {
    const caller = seen.caller;
    try {
      await deps.log({
        requestId,
        method: req.method,
        route,
        capability,
        status: res.status,
        latencyMs: Math.max(0, Math.round(deps.now() - started)),
        rowsReturned: rows,
        nonprofitId: caller ? caller.nonprofitId || null : null,
        credentialKind: caller ? caller.kind : null,
        credentialId: caller
          ? caller.kind === 'api_key'
            ? caller.keyRowId
            : caller.grantId
          : null,
      });
    } catch {
      // The log must never cost the caller the answer.
    }
    return res;
  };

  const planned = await plan(req, url, requestId);
  route = planned.route;
  if (!planned.ok) return finish(planned.response, null);
  capability = planned.capability;

  const headers = new Headers({ 'content-type': 'application/json' });
  const authorization = req.headers.get('authorization');
  if (authorization !== null) headers.set('authorization', authorization);
  const origin = req.headers.get('origin');
  if (origin !== null) headers.set('origin', origin);
  const inner = new Request('https://mindlight.studio/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: requestId, ...planned.message }),
  });

  const pipelineRes = await handleMcpRequest(inner, observe(deps.pipeline(), seen));
  const extra = { 'x-request-id': requestId, ...rateHeaders(deps.callsPerMinute, seen.rate) };
  const translated = await translatePipelineResponse(pipelineRes, requestId, extra);
  if (!translated.ok) return finish(translated.response, null);

  const caller = seen.caller;
  const organizationId = caller ? caller.nonprofitId || null : null;

  if (planned.capability === null) {
    const tools = Array.isArray(translated.result.tools) ? translated.result.tools : [];
    const names = new Set(
      tools.filter(isRecord).map((t) => (typeof t.name === 'string' ? t.name : '')),
    );
    const routes = REST_ROUTES.filter((r) => names.has(r.capability)).map(
      (r) => `${r.method} /api/v1${r.path}`,
    );
    if ([...names].some((n) => stageTools().capabilities.has(n)))
      routes.push('POST /api/v1/proposals');
    return finish(
      jsonResponse(
        200,
        {
          data: {
            organizationId,
            credential: caller ? { kind: caller.kind, scopes: caller.scopes } : null,
            routes: ['GET /api/v1/me', ...routes],
          },
          meta: { apiVersion: API_VERSION, requestId, capability: null, organizationId },
        },
        extra,
      ),
      0,
    );
  }

  const data =
    seen.result && seen.result.ok ? seen.result.data : translated.result.structuredContent;
  const provenance = seen.result && seen.result.ok ? (seen.result.provenance ?? null) : null;
  const rows = countRows(data);
  const staged = planned.capability !== null && route === 'POST /proposals';
  return finish(
    jsonResponse(
      staged ? 202 : 200,
      {
        data: data ?? null,
        meta: {
          apiVersion: API_VERSION,
          requestId,
          capability: planned.capability,
          organizationId,
          rowsReturned: rows,
        },
        provenance,
      },
      extra,
    ),
    rows,
  );
}
