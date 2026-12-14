/**
 * RFC 9457 problem responses for the REST door. Every error the API returns
 * has this one shape, with a stable `type` a client can branch on and the
 * request id it can quote to support.
 *
 * No `any`. No em dashes.
 */

export const PROBLEM_BASE = 'https://mindlight.studio/developers/errors#';

export type ProblemType =
  | 'not-enabled'
  | 'not-found'
  | 'method-not-allowed'
  | 'bad-request'
  | 'unauthorized'
  | 'forbidden'
  | 'rate-limited'
  | 'capability-refused'
  | 'unavailable'
  | 'payload-too-large'
  | 'internal';

const TITLES: Record<ProblemType, string> = {
  'not-enabled': 'The Mind Light API is not available yet',
  'not-found': 'No such route',
  'method-not-allowed': 'Method not allowed on this route',
  'bad-request': 'The request is not valid',
  unauthorized: 'Credential missing or not valid',
  forbidden: 'This credential may not do that',
  'rate-limited': 'Too many requests',
  'capability-refused': 'The record could not answer this request',
  unavailable: 'Temporarily unavailable',
  'payload-too-large': 'Request body is too large',
  internal: 'Something went wrong on our side',
};

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail: string;
  requestId: string;
};

export function problem(
  kind: ProblemType,
  status: number,
  detail: string,
  requestId: string,
  headers: Record<string, string> = {},
): Response {
  const body: Problem = {
    type: PROBLEM_BASE + kind,
    title: TITLES[kind],
    status,
    detail,
    requestId,
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/problem+json',
      'cache-control': 'no-store',
      'x-request-id': requestId,
      ...headers,
    },
  });
}

/** The problem kind for an HTTP status the MCP pipeline answered with. */
export function kindForStatus(status: number): ProblemType {
  if (status === 400) return 'bad-request';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 405) return 'method-not-allowed';
  if (status === 413) return 'payload-too-large';
  if (status === 429) return 'rate-limited';
  if (status === 503) return 'unavailable';
  return 'internal';
}
