/**
 * Translates the MCP pipeline's JSON-RPC answer into a REST response: the
 * success envelope, or an RFC 9457 problem. Pure; no I/O.
 *
 * No `any`. No em dashes.
 */

import { ErrorCode } from '../../mcp/lib/protocol.ts';
import { kindForStatus, problem } from './problem.ts';

export const API_VERSION = '1';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rows in a capability answer, for the usage log: a top-level array's length,
 * or the summed length of the arrays an object carries, or 1 for a single
 * record. An estimate for metering display, never a security boundary (the
 * egress budget is that, and it runs inside the pipeline).
 */
export function countRows(data: unknown): number {
  if (Array.isArray(data)) return data.length;
  if (!isRecord(data)) return data === null || data === undefined ? 0 : 1;
  let total = 0;
  let sawArray = false;
  for (const value of Object.values(data)) {
    if (Array.isArray(value)) {
      sawArray = true;
      total += value.length;
    }
  }
  return sawArray ? total : 1;
}

const PASS_HEADERS = ['retry-after', 'www-authenticate'];

function passHeaders(from: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of PASS_HEADERS) {
    const value = from.get(name);
    if (value !== null) out[name] = value;
  }
  return out;
}

const EGRESS_LIMIT = /daily record limit/i;
const EGRESS_UNAVAILABLE = /budget verification is temporarily unavailable/i;

export type Translated =
  { ok: true; result: Record<string, unknown> } | { ok: false; response: Response; status: number };

/** The pipeline's response as either its JSON-RPC result or the problem to answer with. */
export async function translatePipelineResponse(
  res: Response,
  requestId: string,
  extraHeaders: Record<string, string>,
): Promise<Translated> {
  const headers = { ...extraHeaders, ...passHeaders(res.headers) };
  const fail = (status: number, detail: string) => ({
    ok: false as const,
    status,
    response: problem(kindForStatus(status), status, detail, requestId, headers),
  });

  let body: unknown = null;
  const text = await res.text();
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      return fail(500, 'The record pipeline answered in an unexpected shape.');
    }
  }
  if (!isRecord(body)) {
    return fail(res.status >= 400 ? res.status : 500, 'The record pipeline gave no answer.');
  }

  const error = body.error;
  if (isRecord(error)) {
    const message = typeof error.message === 'string' ? error.message : 'Request refused.';
    if (res.status !== 200) return fail(res.status, message);
    if (error.code === ErrorCode.InvalidParams) return fail(400, message);
    if (error.code === ErrorCode.MethodNotFound) return fail(404, message);
    return fail(500, message);
  }

  const result = body.result;
  if (!isRecord(result)) return fail(500, 'The record pipeline gave no result.');

  if (result.isError === true) {
    const content = Array.isArray(result.content) ? result.content : [];
    const first = content.find(isRecord);
    const detail =
      first && typeof first.text === 'string' ? first.text : 'The capability refused this request.';
    if (EGRESS_LIMIT.test(detail)) {
      return {
        ok: false,
        status: 429,
        response: problem('rate-limited', 429, detail, requestId, headers),
      };
    }
    if (EGRESS_UNAVAILABLE.test(detail)) return fail(503, detail);
    return {
      ok: false,
      status: 422,
      response: problem('capability-refused', 422, detail, requestId, headers),
    };
  }
  return { ok: true, result };
}

export function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
}
