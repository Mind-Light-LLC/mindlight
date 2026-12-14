import { getSessionAuth, isAuthConfigured } from '@api/domains/auth';

const AI_PROXY_URL = '/api/ai';

/** Headers for /api/ai - requires signed-in Supabase user (see api/ai.js). */
async function getAiProxyAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (!isAuthConfigured()) return headers;
  const {
    data: { session },
  } = await getSessionAuth();
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return headers;
}

/** Lowercase hex sha256 of the exact UTF-8 bytes of `text`. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Build JSON + CloudFront OAC payload-hash + Bearer auth headers for `/api/ai`. */
export async function buildAiProxyHeaders(body: string): Promise<Record<string, string>> {
  return {
    'Content-Type': 'application/json',
    'x-amz-content-sha256': await sha256Hex(body),
    ...(await getAiProxyAuthHeaders()),
  };
}

/**
 * POST a JSON request to `/api/ai`. On AWS the function URL sits behind
 * CloudFront origin access control, which refuses a POST whose body hash is
 * not in `x-amz-content-sha256` (Lambda accepts no unsigned payload).
 */
export async function fetchAiProxyJson(request: unknown): Promise<Response> {
  const body = JSON.stringify(request);
  const headers = await buildAiProxyHeaders(body);
  return fetch(AI_PROXY_URL, { method: 'POST', headers, body });
}
