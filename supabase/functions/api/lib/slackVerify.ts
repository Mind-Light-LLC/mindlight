/**
 * Slack HMAC-SHA256 request signature verification (`X-Slack-Signature`),
 * signed OAuth v2 `state` token helpers, and Block Kit approval card builders.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

const SLACK_REPLAY_WINDOW_SEC = 300;
const OAUTH_STATE_TTL_SEC = 900;

function timingSafeEqualAscii(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifySlackRequestSignature(opts: {
  readonly signingSecret: string;
  readonly timestampHeader: string | null;
  readonly signatureHeader: string | null;
  readonly rawBody: string;
  readonly nowEpochSec?: number;
}): Promise<boolean> {
  const secret = opts.signingSecret.trim();
  const tsRaw = (opts.timestampHeader ?? '').trim();
  const sigHeader = (opts.signatureHeader ?? '').trim();
  if (!secret || !/^\d{9,12}$/.test(tsRaw) || !sigHeader.startsWith('v0=')) {
    return false;
  }
  const ts = Number(tsRaw);
  const nowSec = opts.nowEpochSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > SLACK_REPLAY_WINDOW_SEC) {
    return false;
  }
  const expected = `v0=${await hmacSha256Hex(secret, `v0:${tsRaw}:${opts.rawBody}`)}`;
  return timingSafeEqualAscii(sigHeader, expected);
}

export async function encodeSignedSlackOAuthState(opts: {
  readonly nonprofitId: string;
  readonly userId: string;
  readonly secret: string;
  readonly nowEpochSec?: number;
}): Promise<string> {
  const issuedAt = opts.nowEpochSec ?? Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({
    n: opts.nonprofitId.trim(),
    u: opts.userId.trim(),
    t: issuedAt,
  });
  const b64 = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const mac = await hmacSha256Hex(opts.secret, `slack-oauth:${b64}`);
  return `${b64}.${mac}`;
}

export async function verifySignedSlackOAuthState(
  stateToken: string | null | undefined,
  secret: string,
  nowEpochSec?: number,
): Promise<{ nonprofitId: string; userId: string } | null> {
  if (!stateToken || !secret.trim()) return null;
  const dot = stateToken.indexOf('.');
  if (dot <= 0) return null;
  const b64 = stateToken.slice(0, dot);
  const mac = stateToken.slice(dot + 1);
  const expected = await hmacSha256Hex(secret, `slack-oauth:${b64}`);
  if (!timingSafeEqualAscii(mac, expected)) return null;
  try {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(padded)) as { n?: unknown; u?: unknown; t?: unknown };
    const nonprofitId = typeof json.n === 'string' ? json.n.trim() : '';
    const userId = typeof json.u === 'string' ? json.u.trim() : '';
    const issuedAt = typeof json.t === 'number' ? json.t : NaN;
    const nowSec = nowEpochSec ?? Math.floor(Date.now() / 1000);
    if (!nonprofitId || !userId || !Number.isFinite(issuedAt)) return null;
    if (nowSec - issuedAt > OAUTH_STATE_TTL_SEC || issuedAt - nowSec > 60) return null;
    return { nonprofitId, userId };
  } catch {
    return null;
  }
}

export function buildSlackWorkItemApprovalBlocks(opts: {
  readonly workItemId: string;
  readonly nonprofitId: string;
  readonly organizationName: string;
  readonly title: string;
  readonly description?: string | null;
}): Array<Record<string, unknown>> {
  const actionValue = JSON.stringify({
    nonprofitId: opts.nonprofitId,
    workItemId: opts.workItemId,
  });
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*${opts.title}*\n${opts.description || 'Staged for human review in Mind Light.'}`,
      },
    },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `Mind Light Governance · ${opts.organizationName} · Only workspace approvers can execute.`,
        },
      ],
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Approve & Execute' },
          style: 'primary',
          action_id: 'phil_slack_approve',
          value: actionValue,
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Reject' },
          style: 'danger',
          action_id: 'phil_slack_reject',
          value: actionValue,
        },
      ],
    },
  ];
}
