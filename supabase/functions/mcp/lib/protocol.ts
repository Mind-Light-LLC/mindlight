/**
 * MCP wire protocol for the `mcp` Edge function: JSON-RPC 2.0 over Streamable
 * HTTP, served statelessly, for BOTH protocol eras.
 *
 * MODERN (2026-07-28 and later): no handshake. Every request carries its
 * protocol version in `params._meta`, mirrored in the `MCP-Protocol-Version`,
 * `Mcp-Method` and `Mcp-Name` headers, and every result carries `resultType`.
 * `server/discover` is mandatory.
 *
 * LEGACY (2025-11-25 and earlier): the client opens with `initialize`. The
 * agents an executive director actually has (Claude, ChatGPT, Copilot) were
 * built against these revisions, so refusing them would refuse the people this
 * server exists for. The spec allows one endpoint to serve both eras, and a
 * legacy session id is optional, so legacy is served statelessly too.
 *
 * This module is pure: it parses, validates and shapes messages. It knows
 * nothing about callers, capabilities or the database.
 *
 * No `any`. No em dashes.
 */

export const MODERN_VERSIONS = ['2026-07-28'] as const;
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
export const SUPPORTED_VERSIONS: readonly string[] = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];

export const SERVER_INFO = { name: 'mindlight', title: 'Mind Light', version: '1.0.0' } as const;

export const SERVER_INSTRUCTIONS =
  "Reads one nonprofit's Mind Light record: grants, awards and allocations, " +
  'compliance and reporting readiness, programs, finance summaries, and the ' +
  'approvals queue. The organization is fixed by the credential. Every answer ' +
  'traces to a row the organization owns; cite it rather than restating it as fact.';

/** JSON-RPC and MCP error codes this server emits. */
export const ErrorCode = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  /** Implementation-defined range: the caller is not allowed, or is over its limit. */
  Unauthorized: -32001,
  HeaderMismatch: -32020,
  UnsupportedProtocolVersion: -32022,
} as const;

export type JsonRpcId = string | number;

export type JsonRpcRequest = {
  jsonrpc: '2.0';
  /** Absent on a notification. */
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
};

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: JsonRpcId | null; result: Record<string, unknown> }
  | {
      jsonrpc: '2.0';
      id: JsonRpcId | null;
      error: { code: number; message: string; data?: unknown };
    };

export type Era = 'modern' | 'legacy';

const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const META_SERVER_INFO = 'io.modelcontextprotocol/serverInfo';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parse one POST body into a single request, or the error to answer with. */
export function parseMessage(
  text: string,
): { ok: true; message: JsonRpcRequest } | { ok: false; response: JsonRpcResponse } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, response: rpcError(null, ErrorCode.ParseError, 'Body is not valid JSON') };
  }
  // Batching was removed in 2025-06-18. One message per POST.
  if (!isRecord(raw) || raw.jsonrpc !== '2.0' || typeof raw.method !== 'string') {
    return {
      ok: false,
      response: rpcError(null, ErrorCode.InvalidRequest, 'Expected one JSON-RPC 2.0 request'),
    };
  }
  const id = raw.id;
  if (id !== undefined && typeof id !== 'string' && typeof id !== 'number') {
    return { ok: false, response: rpcError(null, ErrorCode.InvalidRequest, 'Invalid id') };
  }
  if (raw.params !== undefined && !isRecord(raw.params)) {
    return { ok: false, response: rpcError(id ?? null, ErrorCode.InvalidParams, 'Invalid params') };
  }
  return {
    ok: true,
    message: {
      jsonrpc: '2.0',
      ...(id !== undefined ? { id } : {}),
      method: raw.method,
      ...(raw.params !== undefined ? { params: raw.params as Record<string, unknown> } : {}),
    },
  };
}

/** The protocol version a modern request declares in its `_meta`, if any. */
export function declaredVersion(message: JsonRpcRequest): string | null {
  const meta = message.params?._meta;
  if (!isRecord(meta)) return null;
  const version = meta[META_VERSION];
  return typeof version === 'string' ? version : null;
}

/** A request with `_meta` protocol version is modern; `initialize` and the rest are legacy. */
export function eraOf(message: JsonRpcRequest): Era {
  return declaredVersion(message) !== null ? 'modern' : 'legacy';
}

/** Decode the spec's `=?base64?...?=` sentinel, or return the value as sent. */
export function decodeHeaderValue(value: string): string {
  const match = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(value);
  if (!match) return value;
  try {
    const bytes = Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return value;
  }
}

/**
 * Validate a modern request: a version this server speaks, and headers that
 * match the body. The header check exists so an intermediary routing on a
 * header can never be told one thing while this server executes another.
 */
export function validateModern(
  headers: Headers,
  message: JsonRpcRequest,
): { status: number; response: JsonRpcResponse } | null {
  const id = message.id ?? null;
  const version = declaredVersion(message) ?? '';
  if (!(MODERN_VERSIONS as readonly string[]).includes(version)) {
    return {
      status: 400,
      response: rpcError(id, ErrorCode.UnsupportedProtocolVersion, 'Unsupported protocol version', {
        supported: SUPPORTED_VERSIONS,
        requested: version,
      }),
    };
  }
  const mismatch = (detail: string) => ({
    status: 400,
    response: rpcError(id, ErrorCode.HeaderMismatch, `Header mismatch: ${detail}`),
  });
  if (headers.get('mcp-protocol-version') !== version) {
    return mismatch('MCP-Protocol-Version is missing or does not match _meta');
  }
  if (headers.get('mcp-method') !== message.method) {
    return mismatch('Mcp-Method is missing or does not match the body method');
  }
  if (message.method === 'tools/call') {
    const header = headers.get('mcp-name');
    const name = message.params?.name;
    if (header === null || typeof name !== 'string' || decodeHeaderValue(header) !== name) {
      return mismatch('Mcp-Name is missing or does not match params.name');
    }
  }
  return null;
}

/** Pick the legacy version to answer `initialize` with: the client's, if we speak it. */
export function negotiateLegacyVersion(requested: unknown): string {
  if (typeof requested === 'string' && (LEGACY_VERSIONS as readonly string[]).includes(requested)) {
    return requested;
  }
  return LEGACY_VERSIONS[0];
}

export function rpcError(
  id: JsonRpcId | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}

/**
 * Wrap a result for the era that asked. Modern results carry `resultType` and
 * identify the server in `_meta`; legacy results stay in the legacy shape.
 */
export function rpcResult(
  id: JsonRpcId | null,
  era: Era,
  result: Record<string, unknown>,
): JsonRpcResponse {
  if (era === 'legacy') return { jsonrpc: '2.0', id, result };
  const meta = isRecord(result._meta) ? result._meta : {};
  return {
    jsonrpc: '2.0',
    id,
    result: {
      resultType: 'complete',
      ...result,
      _meta: { ...meta, [META_SERVER_INFO]: SERVER_INFO },
    },
  };
}

/** The `server/discover` result. Cacheable: it does not vary by caller. */
export function discoverResult(): Record<string, unknown> {
  return {
    supportedVersions: SUPPORTED_VERSIONS,
    capabilities: { tools: {} },
    instructions: SERVER_INSTRUCTIONS,
    ttlMs: 3_600_000,
    cacheScope: 'public',
  };
}

/** The legacy `initialize` result. */
export function initializeResult(requestedVersion: unknown): Record<string, unknown> {
  return {
    protocolVersion: negotiateLegacyVersion(requestedVersion),
    capabilities: { tools: { listChanged: false } },
    serverInfo: SERVER_INFO,
    instructions: SERVER_INSTRUCTIONS,
  };
}
