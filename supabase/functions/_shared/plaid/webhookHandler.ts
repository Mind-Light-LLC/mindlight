/**
 * Plaid webhook receiver: signature verification plus the ITEM / TRANSACTIONS
 * branching that keeps a connection's state honest.
 *
 * WHY THIS MOVED OUT OF plaid-api
 * plaid-api runs with verify_jwt = true, and it was also the URL registered as
 * Plaid's webhook. Plaid sends no Supabase JWT, so the gateway 401'd every
 * delivery before the handler ran: ITEM_LOGIN_REQUIRED, PENDING_EXPIRATION,
 * USER_PERMISSION_REVOKED and every transaction update silently vanished. The
 * webhook-detection branch inside plaid-api's router was unreachable in
 * production. Update mode was implemented but never triggered, because its
 * trigger arrives by webhook.
 *
 * The fix mirrors the Stripe split already in this codebase: the processing
 * lives here, and a dedicated plaid-webhook function deploys with
 * verify_jwt = false. plaid-api cannot simply be flipped to false, because it
 * also serves authenticated actions that need the JWT.
 *
 * Authentication is therefore the Plaid-Verification JWT signature check
 * below, not the Supabase gateway. It fails closed: verification runs unless a
 * deliberate local opt-out is set. See maySkipPlaidVerification.
 */
import { getSupabaseClient, type PlaidConfig } from './config.ts';
import { syncTransactionsForItem } from './transactionSync.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';

/**
 * Returns Uint8Array<ArrayBuffer> rather than a bare Uint8Array. The default
 * `Uint8Array<ArrayBufferLike>` includes SharedArrayBuffer, which crypto.subtle
 * will not accept as a BufferSource, so the bare annotation fails under strict.
 * The original in plaid-api had the same latent issue and only escaped because
 * that file is not in the strict gate.
 */
function base64urlDecode(str: string): Uint8Array<ArrayBuffer> {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) base64 += '=';
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function verifyPlaidWebhook(
  req: Request,
  rawBody: string,
  baseUrl: string,
  clientId: string,
  secret: string,
): Promise<{ verified: boolean; error?: string }> {
  try {
    const verificationHeader = req.headers.get('Plaid-Verification');
    if (!verificationHeader) return { verified: false, error: 'Missing Plaid-Verification header' };

    const [headerB64] = verificationHeader.split('.');
    const headerJson = new TextDecoder().decode(base64urlDecode(headerB64));
    const header = JSON.parse(headerJson);
    if (header.alg !== 'ES256')
      return { verified: false, error: `Unexpected algorithm: ${header.alg}` };

    const kid = header.kid;
    if (!kid) return { verified: false, error: 'Missing kid in JWT header' };

    const jwkResponse = await fetchNoRedirect(`${baseUrl}/webhook_verification_key/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, secret, key_id: kid }),
    });
    const jwkData = await jwkResponse.json();
    if (!jwkResponse.ok || !jwkData.key)
      return { verified: false, error: 'Failed to fetch verification key' };

    const publicKey = await crypto.subtle.importKey(
      'jwk',
      jwkData.key,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );

    const parts = verificationHeader.split('.');
    if (parts.length !== 3) return { verified: false, error: 'Malformed JWT' };

    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64urlDecode(parts[2]);
    const isValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      signature,
      signedData,
    );
    if (!isValid) return { verified: false, error: 'JWT signature verification failed' };

    const payloadJson = new TextDecoder().decode(base64urlDecode(parts[1]));
    const payload = JSON.parse(payloadJson);

    const now = Math.floor(Date.now() / 1000);
    if (now - payload.iat > 300) return { verified: false, error: 'Webhook token expired' };

    if (payload.request_body_sha256) {
      const bodyBytes = new TextEncoder().encode(rawBody);
      const hashBuffer = await crypto.subtle.digest('SHA-256', bodyBytes);
      const computedHash = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (computedHash !== payload.request_body_sha256)
        return { verified: false, error: 'Body hash mismatch' };
    }

    return { verified: true };
  } catch (err) {
    return { verified: false, error: `Verification error: ${(err as Error).message}` };
  }
}

/**
 * Whether signature verification may be skipped. False for every input except
 * one doubly-explicit local opt-out: a sandbox Plaid environment AND
 * ENVIRONMENT=development.
 *
 * The previous shape was `if (plaidEnv !== 'sandbox') verify`, and config.ts
 * defaults plaidEnv to 'sandbox' when PLAID_ENV is unset. An UNSET variable
 * therefore disabled the only caller check this function has: plaid-webhook
 * deploys with verify_jwt = false, so nothing else authenticates the POST, and
 * anyone could flip plaid_connections.status or trigger a transaction sync by
 * posting unsigned JSON. A default has to fail in the safe direction on an
 * unauthenticated endpoint, so the opt-out is now something a person sets on
 * purpose rather than something an absent variable grants.
 *
 * ENVIRONMENT is not 'development' on the deployed project, so production
 * verifies whatever PLAID_ENV happens to say. Same shape as the Stripe handler
 * in _shared/stripe/webhookHandler.ts, which fails closed unless
 * ENVIRONMENT === 'development' is explicitly set.
 */
export function maySkipPlaidVerification(
  plaidEnv: string,
  environment: string | undefined,
): boolean {
  return plaidEnv === 'sandbox' && environment === 'development';
}

export async function handlePlaidWebhook(req: Request, config: PlaidConfig): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const rawBody = await req.text();
  let body: any;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  const { clientId, secret, baseUrl, plaidEnv } = config;
  const webhookType = body.webhook_type;
  const webhookCode = body.webhook_code;
  const itemId = body.item_id;

  console.log(`[PLAID-WEBHOOK] Received: ${webhookType}.${webhookCode} for item ${itemId}`); // pre-commit-guard-allow

  // Verify unless a person deliberately opted out for local work. This is the
  // only authentication on the endpoint, so the branch defaults to verifying.
  if (maySkipPlaidVerification(plaidEnv, Deno.env.get('ENVIRONMENT'))) {
    console.warn(
      '[PLAID-WEBHOOK] PLAID_ENV=sandbox and ENVIRONMENT=development — skipping signature verification (dev only)',
    );
  } else {
    const { verified, error } = await verifyPlaidWebhook(req, rawBody, baseUrl, clientId, secret);
    if (!verified) {
      console.error(`[PLAID-WEBHOOK] Verification failed: ${error}`);
      return new Response(JSON.stringify({ error: 'Webhook verification failed' }), {
        status: 401,
      });
    }
  }

  const supabase = getSupabaseClient();

  try {
    if (webhookType === 'TRANSACTIONS') {
      if (
        [
          'SYNC_UPDATES_AVAILABLE',
          'INITIAL_UPDATE',
          'HISTORICAL_UPDATE',
          'DEFAULT_UPDATE',
        ].includes(webhookCode)
      ) {
        const result = await syncTransactionsForItem(itemId, supabase, baseUrl, clientId, secret);
        return new Response(JSON.stringify({ received: true, ...result }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (webhookCode === 'TRANSACTIONS_REMOVED') {
        const removedIds = body.removed_transactions || [];
        if (removedIds.length > 0) {
          const { data: conn } = await supabase
            .from('plaid_connections')
            .select('nonprofit_id')
            .eq('item_id', itemId)
            .single();
          if (conn) {
            await supabase
              .from('financial_transactions')
              .update({ status: 'void' })
              .eq('nonprofit_id', conn.nonprofit_id)
              .eq('source', 'plaid')
              .in('external_id', removedIds);
          }
        }
        return new Response(JSON.stringify({ received: true, removed: removedIds.length }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    if (webhookType === 'ITEM') {
      if (webhookCode === 'ERROR') {
        const plaidError = body.error;
        const newStatus =
          plaidError?.error_code === 'ITEM_LOGIN_REQUIRED' ? 'login_required' : 'error';
        await supabase
          .from('plaid_connections')
          .update({
            status: newStatus,
            error_code: plaidError?.error_code || 'UNKNOWN',
            error_message: plaidError?.error_message || 'An error occurred',
          })
          .eq('item_id', itemId);
        return new Response(JSON.stringify({ received: true, status: newStatus }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (webhookCode === 'PENDING_EXPIRATION') {
        await supabase
          .from('plaid_connections')
          .update({
            consent_expiration: body.consent_expiration_time,
            error_message: `Bank connection consent expires on ${body.consent_expiration_time}. Please re-link.`,
          })
          .eq('item_id', itemId);
        return new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (webhookCode === 'USER_PERMISSION_REVOKED') {
        await supabase
          .from('plaid_connections')
          .update({
            status: 'revoked',
            error_message: 'Bank access was revoked. Please reconnect.',
          })
          .eq('item_id', itemId);
        return new Response(JSON.stringify({ received: true, status: 'revoked' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    // Always return 200 to prevent Plaid retries
    return new Response(JSON.stringify({ received: true, error: (error as Error).message }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
