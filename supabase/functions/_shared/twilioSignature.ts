// ═══════════════════════════════════════════════════════════════════════════
// TWILIO INBOUND WEBHOOK HELPERS (shared)
// ═══════════════════════════════════════════════════════════════════════════
// Signature verification, media fetch, outbound send, and TwiML replies, shared
// by inbound Twilio handlers. sms-gateway and mms-inventory both verify here
// since 2026-09-22 (sms-gateway used to carry its own inlined copy). HMAC-SHA1
// over url + sorted params, keyed by the account auth token. Deno runtime.
// ═══════════════════════════════════════════════════════════════════════════

/** Constant-time string comparison so a mismatch does not leak via timing. */
export function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Which webhook a signature is being checked for. Twilio signs over the EXACT
 * URL configured in its console for that number, so every inbound function
 * validates against its own URL. One shared URL cannot validate two webhooks:
 * until 2026-09-22 sms-gateway and mms-inventory both read `TWILIO_WEBHOOK_URL`,
 * so whichever function that value did not name refused every real message.
 *
 * Env var NAMES read here (never values):
 *   - `SUPABASE_URL`: set by the Supabase runtime. The default expected URL is
 *     `${SUPABASE_URL}/functions/v1/<functionName>` plus the request's query.
 *   - `overrideEnv` (optional, per function): the exact console URL, for when
 *     Twilio is pointed somewhere other than the default (a custom domain).
 *   - `legacyEnv` (sms-gateway only): `TWILIO_WEBHOOK_URL`, kept for backward
 *     compatibility and honoured ONLY when its path ends in `/<functionName>`,
 *     so a value naming the other webhook can never validate this one.
 *   - `TWILIO_AUTH_TOKEN`: the HMAC key.
 */
export type TwilioWebhookTarget = {
  functionName: string;
  overrideEnv: string;
  legacyEnv?: string;
};

export const SMS_GATEWAY_WEBHOOK: TwilioWebhookTarget = {
  functionName: 'sms-gateway',
  overrideEnv: 'TWILIO_WEBHOOK_URL_SMS_GATEWAY',
  legacyEnv: 'TWILIO_WEBHOOK_URL',
};

export const MMS_INVENTORY_WEBHOOK: TwilioWebhookTarget = {
  functionName: 'mms-inventory',
  overrideEnv: 'TWILIO_WEBHOOK_URL_MMS_INVENTORY',
};

function readEnv(name: string | undefined): string {
  if (!name) return '';
  return Deno.env.get(name)?.trim() ?? '';
}

/** True when `raw` parses as a URL whose path ends in `/<functionName>`. */
function namesFunction(raw: string, functionName: string): boolean {
  try {
    const path = new URL(raw).pathname.replace(/\/+$/, '');
    return path.endsWith(`/${functionName}`);
  } catch {
    return false;
  }
}

/**
 * The pre-2026-09-22 resolver: `TWILIO_WEBHOOK_URL`, else the forwarded host.
 * Only the last-resort fallback now; new callers pass a target.
 */
export function resolveTwilioWebhookUrl(req: Request): string {
  const configured = Deno.env.get('TWILIO_WEBHOOK_URL')?.trim();
  if (configured) return configured;
  const url = new URL(req.url);
  const host = req.headers.get('host') ?? url.host;
  return `https://${host}${url.pathname}${url.search}`;
}

/**
 * Every URL a signature for `target` may legitimately be computed over, most
 * specific first. The derived URL is always a candidate when `SUPABASE_URL` is
 * set, so an override that drifted from the console cannot lock the door. The
 * forwarded-host reconstruction is used only when nothing else is known,
 * because behind the Supabase proxy the request path is not the public path.
 */
export function expectedTwilioWebhookUrls(req: Request, target: TwilioWebhookTarget): string[] {
  const search = new URL(req.url).search;
  const candidates: string[] = [];
  const override = readEnv(target.overrideEnv);
  if (override) candidates.push(override);
  const legacy = readEnv(target.legacyEnv);
  if (legacy && namesFunction(legacy, target.functionName)) candidates.push(legacy);
  const base = readEnv('SUPABASE_URL').replace(/\/+$/, '');
  if (base) candidates.push(`${base}/functions/v1/${target.functionName}${search}`);
  if (candidates.length === 0) candidates.push(resolveTwilioWebhookUrl(req));
  return [...new Set(candidates)];
}

/** base64(HMAC-SHA1(key, url + sorted(name + value))), Twilio's scheme. */
export async function computeTwilioSignature(
  hmacKey: string,
  url: string,
  params: Record<string, string>,
): Promise<string> {
  let data = url;
  for (const key of Object.keys(params).sort()) data += key + params[key];
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(hmacKey),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(mac)));
}

/**
 * Verify the X-Twilio-Signature header against the target's expected URLs.
 * Both inbound functions are deployed with --no-verify-jwt, so the signature
 * is the only thing between an anonymous caller and LLM spend + writes. Fail
 * closed: missing token, missing header, or no matching URL all return false.
 * With no target it behaves exactly as it did before 2026-09-22.
 */
export async function isValidTwilioSignature(
  req: Request,
  params: Record<string, string>,
  target?: TwilioWebhookTarget,
): Promise<boolean> {
  const signature = req.headers.get('X-Twilio-Signature');
  const hmacKey = Deno.env.get('TWILIO_AUTH_TOKEN')?.trim();
  if (!signature || !hmacKey) return false;
  const urls = target ? expectedTwilioWebhookUrls(req, target) : [resolveTwilioWebhookUrl(req)];
  for (const url of urls) {
    const expected = await computeTwilioSignature(hmacKey, url, params);
    if (constantTimeEquals(expected, signature)) return true;
  }
  return false;
}

function getTwilioAuth(): { accountSid: string; authToken: string; phoneNumber: string } {
  return {
    accountSid: Deno.env.get('TWILIO_ACCOUNT_SID') ?? '',
    authToken: Deno.env.get('TWILIO_AUTH_TOKEN') ?? '',
    phoneNumber: Deno.env.get('TWILIO_PHONE_NUMBER') ?? '',
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Fetch inbound MMS media bytes as base64. Twilio media URLs require account Basic auth. */
export async function fetchTwilioMedia(
  mediaUrl: string,
): Promise<{ base64: string; mediaType: string } | null> {
  const { accountSid, authToken } = getTwilioAuth();
  if (!accountSid || !authToken) return null;

  // Only attach account credentials to the canonical Twilio media host (the host
  // Twilio sets as MediaUrlN). Refusing others prevents leaking Basic-auth creds
  // if a media URL is ever unexpected. Twilio 302-redirects to its CDN and fetch
  // drops the Authorization header on the cross-origin hop.
  let host: string;
  try {
    host = new URL(mediaUrl).host;
  } catch {
    return null;
  }
  if (host !== 'api.twilio.com') return null;

  // Bound the download. MMS media is carrier-capped well under this; refusing an
  // oversized payload prevents an OOM / vision-token-cost DoS. Twilio 302s to its
  // CDN and Deno strips the Authorization header on the cross-origin hop, so the
  // Basic-auth credentials are never sent to the redirected host.
  const MAX_MEDIA_BYTES = 6_000_000;
  let resp: Response;
  try {
    resp = await fetch(mediaUrl, {
      headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}` },
      redirect: 'follow',
    });
  } catch {
    return null;
  }
  if (!resp.ok) return null;
  const declaredLen = Number(resp.headers.get('content-length') ?? '');
  if (Number.isFinite(declaredLen) && declaredLen > MAX_MEDIA_BYTES) return null;
  const buf = await resp.arrayBuffer();
  if (buf.byteLength > MAX_MEDIA_BYTES) return null;
  const mediaType = resp.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
  return { base64: bytesToBase64(new Uint8Array(buf)), mediaType };
}

/** Send an SMS out-of-band (best-effort; subject to A2P registration). */
export async function sendSms(to: string, body: string): Promise<boolean> {
  const { accountSid, authToken, phoneNumber } = getTwilioAuth();
  if (!accountSid || !authToken || !phoneNumber) return false;
  try {
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ From: phoneNumber, To: to, Body: body }),
      },
    );
    return resp.ok;
  } catch {
    return false;
  }
}

/** A TwiML <Message> reply (Twilio delivers it as an SMS; subject to A2P gating). */
export function twimlMessage(text: string): Response {
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${safe}</Message></Response>`;
  return new Response(twiml, { headers: { 'Content-Type': 'text/xml' } });
}

/** Empty TwiML: accept the webhook, send no reply. */
export function twimlEmpty(): Response {
  return new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    headers: { 'Content-Type': 'text/xml' },
  });
}
