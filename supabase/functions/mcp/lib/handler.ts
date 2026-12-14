/**
 * The `mcp` request handler: one POST, one JSON-RPC message, one answer.
 *
 * Order matters and is the security argument:
 *   1. kill switch, Origin, HTTP method, body size: before anything is parsed
 *   2. parse, then era-specific validation (modern headers must match the body)
 *   3. methods that reveal nothing (`server/discover`, `initialize`, `ping`)
 *   4. caller resolution (the key, its scope, and the organization's own
 *      switch for outside agents, off by default and failing closed), the key
 *      owner's standing, then the rate limit, all BEFORE any capability runs
 *   5. `tools/list` / `tools/call`, served only from the v1 allowlists
 *
 * A read `tools/call` passes the allowlist, not the catalog, as `invoke`'s
 * catalog, so a capability outside it is unknown to the registry for this
 * request even if a future bug let its name through the lookup above. A stage
 * `tools/call` never reaches a handler at all: it becomes a pending work item.
 *
 * Everything with a side effect arrives through `McpDeps`, so the tests drive
 * this file with no network and no database.
 *
 * No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityContext,
  CapabilityResult,
} from '../../_shared/world-model/registry/types.ts';
import { MCP_STAGE_SCOPE } from '../../_shared/philApiAuth.ts';
import { relationshipRefusalSentence } from '../../_shared/philV3/toolPacks/relationshipToolGate.ts';
import { personalMemoryWriteTools, servedToolsForCaller } from './allowlist.ts';
import type { CallerResolution, McpCaller, OwnerStanding } from './caller.ts';
import { assertMcpReadPermitted, checkHardBlockedMcpRead } from './scopedReadGuard.ts';
import { clientLabel, stageTools } from './stage.ts';
import { isMetadataRequest } from './oauth.ts';
import {
  discoverResult,
  type Era,
  ErrorCode,
  eraOf,
  initializeResult,
  type JsonRpcResponse,
  parseMessage,
  rpcError,
  rpcResult,
  validateModern,
} from './protocol.ts';

const MAX_BODY_BYTES = 256 * 1024;
const PROVENANCE_META = 'studio.mindlight/provenance';
const CLIENT_INFO_META = 'io.modelcontextprotocol/clientInfo';

export type RateLimitDecision = {
  allowed: boolean;
  unavailable?: boolean;
  remaining: number;
  resetAt: Date | number;
};

export type McpDeps = {
  /** True when MINDLIGHT_MCP_DISABLED is set: the whole endpoint answers 503. */
  disabled: boolean;
  allowedOrigins: readonly string[];
  resolveCaller: (req: Request) => Promise<CallerResolution>;
  verifyOwner: (caller: McpCaller) => Promise<OwnerStanding>;
  resolveStanding?: (caller: McpCaller) => Promise<{ standing: OwnerStanding; caller: McpCaller }>;
  rateLimit: (caller: McpCaller) => Promise<RateLimitDecision>;
  buildContext: (caller: McpCaller) => CapabilityContext;
  invoke: (
    name: string,
    args: Record<string, unknown>,
    ctx: CapabilityContext,
    catalog: readonly Capability[],
  ) => Promise<CapabilityResult>;
  stage: (
    cap: Capability,
    args: Record<string, unknown>,
    ctx: CapabilityContext,
    caller: McpCaller,
    client: string | null,
  ) => Promise<CapabilityResult>;
  /** Records last use on the key. Must not throw into the request. */
  touch: (caller: McpCaller) => Promise<void>;
  customCatalog?: readonly Capability[];
  /**
   * Present only when OAuth sign-in is on (MINDLIGHT_MCP_OAUTH=1): the
   * protected-resource metadata served on GET, and the `WWW-Authenticate`
   * value every 401 carries so a connector knows where to sign in.
   */
  oauth?: { metadata: Record<string, unknown>; challenge: string };
};

function respond(
  status: number,
  body: JsonRpcResponse | null,
  headers: Record<string, string> = {},
) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      ...(body === null ? {} : { 'content-type': 'application/json' }),
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function retryAfterSeconds(resetAt: Date | number): string {
  const ms = resetAt instanceof Date ? resetAt.getTime() : Number(resetAt);
  return String(Math.max(1, Math.ceil((ms - Date.now()) / 1000)));
}

/** A capability result as an MCP tool result. Handler failures are tool errors, not protocol errors. */
function toolResult(result: CapabilityResult): Record<string, unknown> {
  if (!result.ok) {
    return { content: [{ type: 'text', text: result.error }], isError: true };
  }
  return {
    content: [{ type: 'text', text: JSON.stringify(result.data) }],
    structuredContent: result.data,
    isError: false,
    ...(result.provenance ? { _meta: { [PROVENANCE_META]: result.provenance } } : {}),
  };
}

/** The client's self-reported name from modern `_meta`, for the approver's line only. */
function clientOf(params: Record<string, unknown> | undefined): string | null {
  const meta = params?._meta;
  if (!isRecord(meta)) return null;
  const info = meta[CLIENT_INFO_META];
  return isRecord(info) ? clientLabel(info.name) : null;
}

export async function handleMcpRequest(req: Request, deps: McpDeps): Promise<Response> {
  if (deps.disabled) {
    return respond(
      503,
      rpcError(null, ErrorCode.InternalError, 'The Mind Light MCP server is switched off.'),
    );
  }
  // Public discovery, readable from anywhere: it names the resource and its
  // sign-in server and nothing about any organization.
  if (deps.oauth && isMetadataRequest(req)) {
    return new Response(JSON.stringify(deps.oauth.metadata), {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'public, max-age=300',
        'access-control-allow-origin': '*',
      },
    });
  }
  const origin = req.headers.get('origin');
  if (origin !== null && !deps.allowedOrigins.includes(origin)) {
    return respond(403, rpcError(null, ErrorCode.InvalidRequest, 'Origin not allowed'));
  }
  if (req.method !== 'POST') {
    return respond(405, null, { allow: 'POST' });
  }
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    return respond(413, rpcError(null, ErrorCode.InvalidRequest, 'Request body is too large'));
  }

  const parsed = parseMessage(text);
  if (!parsed.ok) return respond(400, parsed.response);
  const message = parsed.message;
  const era: Era = eraOf(message);

  if (era === 'modern') {
    const invalid = validateModern(req.headers, message);
    if (invalid) return respond(invalid.status, invalid.response);
  }

  // A notification carries no id and gets no body. `notifications/initialized`
  // is the only one a client sends here, and it changes nothing: this server
  // keeps no session.
  if (message.id === undefined) return respond(202, null);
  const id = message.id;
  const ok = (result: Record<string, unknown>) => respond(200, rpcResult(id, era, result));
  const notFound = () =>
    respond(
      era === 'modern' ? 404 : 200,
      rpcError(id, ErrorCode.MethodNotFound, `Method not found: ${message.method}`),
    );
  const invalidParams = (detail: string) =>
    respond(era === 'modern' ? 400 : 200, rpcError(id, ErrorCode.InvalidParams, detail));
  const unauthorized = (status: number, detail: string, headers: Record<string, string> = {}) =>
    respond(status, rpcError(id, ErrorCode.Unauthorized, detail), headers);

  switch (message.method) {
    case 'server/discover':
      return era === 'modern' ? ok(discoverResult()) : notFound();
    case 'initialize':
      return era === 'legacy' ? ok(initializeResult(message.params?.protocolVersion)) : notFound();
    case 'ping':
      return era === 'legacy' ? ok({}) : notFound();
    case 'tools/list':
    case 'tools/call':
      break;
    default:
      return notFound();
  }

  const resolution = await deps.resolveCaller(req);
  if (!resolution.ok) {
    return unauthorized(
      resolution.refusal.status,
      resolution.refusal.message,
      resolution.refusal.status === 401
        ? { 'www-authenticate': deps.oauth?.challenge ?? 'Bearer realm="mindlight"' }
        : {},
    );
  }
  let caller = resolution.caller;

  // A key dies with its owner's standing; signed-in users verify live seat/supporter access.
  const standingRes = deps.resolveStanding
    ? await deps.resolveStanding(caller)
    : { standing: await deps.verifyOwner(caller), caller };
  caller = standingRes.caller;
  if (standingRes.standing === 'unavailable') {
    return unauthorized(503, 'Could not confirm who issued this key right now. Please retry.');
  }
  if (standingRes.standing === 'denied') {
    return unauthorized(
      403,
      caller.kind === 'api_key'
        ? 'The person who issued this key is no longer an owner or admin of the organization.'
        : 'Your Mind Light account no longer has active access for this agent connection.',
    );
  }

  const limit = await deps.rateLimit(caller);
  if (!limit.allowed) {
    return unauthorized(
      limit.unavailable ? 503 : 429,
      limit.unavailable
        ? 'Could not check the rate limit right now. Please retry.'
        : 'Too many requests for this API key. Please slow down.',
      { 'retry-after': retryAfterSeconds(limit.resetAt) },
    );
  }

  try {
    await deps.touch(caller);
  } catch {
    // Last-used bookkeeping must never cost the caller the answer.
  }

  const callerTools = servedToolsForCaller(caller, deps.customCatalog);
  const canStage = caller.scopes.includes(MCP_STAGE_SCOPE);
  if (message.method === 'tools/list') {
    const tools = [
      ...callerTools.reads.definitions,
      ...callerTools.personalWrites.definitions,
      ...callerTools.stages.definitions,
    ];
    return ok(era === 'modern' ? { tools, ttlMs: 300_000, cacheScope: 'private' } : { tools });
  }

  const name = message.params?.name;
  const args = message.params?.arguments ?? {};
  if (typeof name !== 'string' || !isRecord(args)) {
    return invalidParams('tools/call needs a tool name and an arguments object');
  }

  const read = callerTools.reads.capabilities.get(name);
  if (read) {
    const guard = assertMcpReadPermitted(read, caller, args);
    if (!guard.ok) {
      return unauthorized(guard.status, guard.error);
    }
    return ok(toolResult(await deps.invoke(name, args, deps.buildContext(caller), [read])));
  }
  const personalWrite =
    callerTools.personalWrites.capabilities.get(name) ??
    (caller.createdBy.trim() ? personalMemoryWriteTools().capabilities.get(name) : undefined);
  if (personalWrite) {
    return ok(
      toolResult(await deps.invoke(name, args, deps.buildContext(caller), [personalWrite])),
    );
  }
  const allStageable = stageTools().capabilities.get(name);
  if (allStageable) {
    if (!canStage) {
      return unauthorized(
        403,
        `This key may read but not propose changes (it lacks ${MCP_STAGE_SCOPE}).`,
      );
    }
    const stageable = callerTools.stages.capabilities.get(name);
    if (!stageable) {
      return unauthorized(
        403,
        relationshipRefusalSentence(name, { role: caller.role, callerScope: caller.callerScope }),
      );
    }
    const ctx = deps.buildContext(caller);
    return ok(toolResult(await deps.stage(stageable, args, ctx, caller, clientOf(message.params))));
  }

  const customCap = deps.customCatalog?.find((c) => c.name === name);
  const hardBlock = checkHardBlockedMcpRead(name, customCap, args);
  if (!hardBlock.ok) {
    return unauthorized(hardBlock.status, hardBlock.error);
  }
  if (customCap && customCap.access === 'read') {
    const guard = assertMcpReadPermitted(customCap, caller, args);
    if (!guard.ok) {
      return unauthorized(guard.status, guard.error);
    }
  }
  return invalidParams(`Unknown tool: ${name}`);
}
