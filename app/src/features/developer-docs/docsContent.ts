/**
 * Hand-written content for the developer docs: the sections, the error types,
 * and the quickstart samples. Every claim here mirrors the built `api` Edge
 * function (supabase/functions/api/lib), not the draft spec's open proposals.
 */
import { API_BASE_URL } from './reference.generated';

export const DOCS_SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'quickstart', label: 'Quickstart' },
  { id: 'authentication', label: 'Authentication and keys' },
  { id: 'errors', label: 'Errors' },
  { id: 'rate-limits', label: 'Rate limits' },
  { id: 'reference', label: 'Reference' },
] as const;

export type ProblemDoc = {
  /** The problem `type` suffix, also this row's anchor id. */
  type: string;
  status: string;
  title: string;
  when: string;
};

/** One row per type in supabase/functions/api/lib/problem.ts. */
export const PROBLEM_TYPES: readonly ProblemDoc[] = [
  {
    type: 'not-enabled',
    status: '404',
    title: 'The Mind Light API is not available yet',
    when: 'The API is not switched on yet. Nothing about your key or request is wrong.',
  },
  {
    type: 'not-found',
    status: '404',
    title: 'No such route',
    when: 'The path does not match any route in the reference, or the record does not exist in your organization.',
  },
  {
    type: 'method-not-allowed',
    status: '405',
    title: 'Method not allowed on this route',
    when: 'The path exists but not for this method. The Allow header names the method to use.',
  },
  {
    type: 'bad-request',
    status: '400',
    title: 'The request is not valid',
    when: 'An unknown, repeated or mistyped parameter, a body that is not a JSON object, or a missing reason on a proposal.',
  },
  {
    type: 'unauthorized',
    status: '401',
    title: 'Credential missing or not valid',
    when: 'No Authorization header, or the key is unknown or revoked.',
  },
  {
    type: 'forbidden',
    status: '403',
    title: 'This credential may not do that',
    when: 'The organization is not on the Plus or Pro plan, Agent and API access is switched off for it, the person who made the key lost their standing, the key lacks the scope, or a browser call came from another site.',
  },
  {
    type: 'rate-limited',
    status: '429',
    title: 'Too many requests',
    when: 'Over 120 calls in a minute on this key, or over the 24-hour row budget. Wait for Retry-After.',
  },
  {
    type: 'capability-refused',
    status: '422',
    title: 'The record could not answer this request',
    when: 'The request was well formed but the record answered with an error, for example an id that is not in your organization.',
  },
  {
    type: 'unavailable',
    status: '503',
    title: 'Temporarily unavailable',
    when: 'A safety check could not run, or the API is paused. It fails closed; retry later.',
  },
  {
    type: 'payload-too-large',
    status: '413',
    title: 'Request body is too large',
    when: 'A POST body over 256 KB.',
  },
  {
    type: 'internal',
    status: '500',
    title: 'Something went wrong on our side',
    when: 'An unexpected failure. Quote the requestId to support@mindlight.studio.',
  },
];

export const PROBLEM_TYPE_BASE = 'https://mindlight.studio/developers/errors#';

export const CURL_ME = `curl ${API_BASE_URL}/me \\
  -H "Authorization: Bearer $MINDLIGHT_API_KEY"`;

export const SAMPLE_ME = `{
  "data": {
    "organizationId": "6f1c2a4e-8b3d-4c1a-9e2f-0a7b5d3c1e90",
    "credential": { "kind": "api_key", "scopes": ["mcp:read", "mcp:stage"] },
    "routes": [
      "GET /api/v1/me",
      "GET /api/v1/grant-applications",
      "GET /api/v1/programs",
      "POST /api/v1/proposals"
    ]
  },
  "meta": {
    "apiVersion": "1",
    "requestId": "req_3f9a1c07b2e84d6a9c15",
    "capability": null,
    "organizationId": "6f1c2a4e-8b3d-4c1a-9e2f-0a7b5d3c1e90"
  }
}`;

export const CURL_GRANTS = `curl "${API_BASE_URL}/grant-applications?statusScope=open" \\
  -H "Authorization: Bearer $MINDLIGHT_API_KEY"`;

export const SAMPLE_GRANTS = `{
  "data": {
    "nonprofitId": "6f1c2a4e-8b3d-4c1a-9e2f-0a7b5d3c1e90",
    "statusScope": "open",
    "count": 1,
    "openTotal": 1,
    "coverage": { "scanComplete": true, "scanned": 4, "hasMore": false },
    "applications": [
      {
        "id": "b2d9f6a1-3c4e-4f70-8a19-5e6d7c8b9a01",
        "name": "Community Literacy Fund",
        "funder": "Lakeside Foundation",
        "status": "in_progress",
        "amountRequested": 25000,
        "amountAwarded": null,
        "deadline": "2027-02-15",
        "submitted": null
      }
    ]
  },
  "meta": {
    "apiVersion": "1",
    "requestId": "req_8d2e4b19c6a07f3e5b21",
    "capability": "list_grant_applications",
    "organizationId": "6f1c2a4e-8b3d-4c1a-9e2f-0a7b5d3c1e90",
    "rowsReturned": 1
  },
  "provenance": {
    "source": "nonprofit_grant_applications",
    "asOf": "2026-11-25T18:04:11.512Z"
  }
}`;

export const SAMPLE_PROBLEM = `HTTP/1.1 403 Forbidden
Content-Type: application/problem+json

{
  "type": "${PROBLEM_TYPE_BASE}forbidden",
  "title": "This credential may not do that",
  "status": 403,
  "detail": "Agent and API access is switched off for this organization.",
  "requestId": "req_c41b7e0a9d3f62e8a7b4"
}`;

export const SAMPLE_RATE_HEADERS = `RateLimit-Limit: 120
RateLimit-Remaining: 0
RateLimit-Reset: 23
Retry-After: 23`;
