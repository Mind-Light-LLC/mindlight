/**
 * Spec resolution, base URL, and credential/OAuth binding for `specPages.ts`.
 *
 * Bridges static `SPEC_REGISTRY` connectors (`bloomerang`, `littlegreenlight`,
 * `donorperfect`, `neoncrm`, `blackbaud`, `financialedge`, `hubspot`,
 * `mailchimp`) alongside built-in and human-confirmed dynamic `ConnectorSpec`
 * definitions (`donorbox`, `ramp`, `brex`, `eventbrite`, `mailerlite`,
 * `airtable`, `jotform`, `givebutter`, `zeffy`, `submittable`, and custom
 * confirmed specs). No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { asObj, buildAuthHeaders } from '../adapters/specDrivenMapping.ts';
import { loadConnectorTokens, needsRefresh, saveConnectorTokens } from '../connectorCredentials.ts';
import { normalizeProviderKey } from '../connectorGovernance.ts';
import {
  assertAllowedConnectorBaseUrl,
  getBuiltinDynamicConnectorSpec,
  loadDynamicConnectorSpec,
} from '../connectors/dynamicSpecRegistry.ts';
import type { Authorize } from '../connectors/runtime/restApiKey.ts';
import { specFor } from '../connectors/specs/index.ts';
import type { ConnectorAuth, ConnectorSpec } from '../connectors/types.ts';
import { decryptToken } from '../encryption.ts';
import { fetchGuardedRedirects, fetchNoRedirect } from '../ssrfGuard.ts';
import { oauthCallbackUri } from '../oauthRedirect.ts';
import { ConnectorAuthError } from './types.ts';

export type SpecHttpSend = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<Response>;

export interface SpecSliceDeps {
  request?: SpecHttpSend;
  oauthRequest?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxInlineWaitMs?: number;
  spec?: Readonly<ConnectorSpec>;
  resolveCredentials?: (nonprofitId: string, provider: string) => Promise<Record<string, string>>;
  resolveOAuthToken?: (nonprofitId: string, provider: string) => Promise<string>;
}

export interface ResolvedExecutableSpec {
  spec: Readonly<ConnectorSpec>;
  canonicalSlug: string;
  baseUrl: string;
  headers: Record<string, string>;
  authorize?: Authorize;
  firstPageOverride?: 0 | 1;
  endpointOrder: string[];
  request?: SpecHttpSend;
}

const STATIC_SPEC_META: Readonly<
  Record<
    string,
    {
      baseUrl: string;
      auth?: ConnectorAuth;
      firstPage?: 0 | 1;
      queryKeyParam?: string;
    }
  >
> = {
  bloomerang: {
    baseUrl: 'https://api.bloomerang.co/v2/',
    auth: { style: 'header', header: 'X-API-KEY', from: 'apiKey' },
  },
  littlegreenlight: {
    baseUrl: 'https://api.littlegreenlight.com/api/v1/',
    auth: { style: 'bearer', from: 'apiKey' },
  },
  donorperfect: {
    baseUrl: 'https://api.donorperfect.net/v1/',
    queryKeyParam: 'apiKey',
  },
  neoncrm: {
    baseUrl: 'https://api.neoncrm.com/v2/',
    auth: { style: 'basic', user: 'orgId', pass: 'apiKey' },
    firstPage: 0,
  },
  hubspot: {
    baseUrl: 'https://api.hubapi.com/crm/v3/objects/',
  },
  blackbaud: {
    baseUrl: 'https://api.sky.blackbaud.com/',
  },
  financialedge: {
    baseUrl: 'https://api.sky.blackbaud.com/',
  },
};

export function canonicalSpecSlug(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s === 'lgl') return 'littlegreenlight';
  if (s === 'neon') return 'neoncrm';
  if (s === 'financial_edge' || s === 'fenxt') return 'financialedge';
  return normalizeProviderKey(s) || s;
}

async function decryptExtraCredentials(
  client: SupabaseClient,
  nonprofitId: string,
  provider: string,
): Promise<Record<string, string>> {
  const tokens =
    (await loadConnectorTokens(client, nonprofitId, provider)) ??
    (provider !== canonicalSpecSlug(provider)
      ? await loadConnectorTokens(client, nonprofitId, canonicalSpecSlug(provider))
      : null);
  const extra = asObj(tokens?.extra);
  if (!tokens || Object.keys(extra).length === 0) {
    throw new ConnectorAuthError(provider, 401, `No API credentials stored for ${provider}`);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(extra)) {
    if (typeof v === 'string' && v) {
      out[k] = await decryptToken(v);
    }
  }
  return out;
}

async function refreshStandardOAuth(
  client: SupabaseClient,
  nonprofitId: string,
  connectorId: string,
  slug: string,
  oauthSend: (url: string, init: RequestInit) => Promise<Response>,
  forceRefresh: boolean,
): Promise<string> {
  const tokens = await loadConnectorTokens(client, nonprofitId, slug);
  if (!tokens) {
    throw new ConnectorAuthError(slug, 401, `No OAuth credentials stored for ${slug}`);
  }
  if (!forceRefresh && !needsRefresh(tokens) && tokens.accessToken) {
    return tokens.accessToken;
  }
  if (slug === 'mailchimp') {
    if (!tokens.accessToken) {
      throw new ConnectorAuthError(slug, 401, 'Mailchimp access token missing');
    }
    return tokens.accessToken;
  }
  if (!tokens.refreshToken) {
    throw new ConnectorAuthError(
      slug,
      401,
      `${slug} access token expired and no refresh token is stored`,
    );
  }
  const isSky = slug === 'blackbaud' || slug === 'financialedge';
  const tokenUrl = isSky
    ? 'https://oauth2.sky.blackbaud.com/token'
    : 'https://api.hubapi.com/oauth/v1/token';
  const clientId = Deno.env.get(isSky ? 'BLACKBAUD_CLIENT_ID' : 'HUBSPOT_CLIENT_ID') ?? '';
  const clientSecret =
    Deno.env.get(isSky ? 'BLACKBAUD_CLIENT_SECRET' : 'HUBSPOT_CLIENT_SECRET') ?? '';
  const redirectUri = oauthCallbackUri(isSky ? slug : 'hubspot');

  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const bodyParams: Record<string, string> = {
    grant_type: 'refresh_token',
    refresh_token: tokens.refreshToken,
    redirect_uri: redirectUri,
  };
  if (isSky) {
    headers.Authorization = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
  } else {
    bodyParams.client_id = clientId;
    bodyParams.client_secret = clientSecret;
  }

  const resp = await oauthSend(tokenUrl, {
    method: 'POST',
    headers,
    body: new URLSearchParams(bodyParams),
  });
  const parsed = asObj(await resp.json().catch(() => ({})));
  const freshAccess = typeof parsed.access_token === 'string' ? parsed.access_token.trim() : '';
  if (!resp.ok || !freshAccess) {
    throw new ConnectorAuthError(slug, resp.status || 401, `${slug} OAuth token refresh failed`);
  }
  await saveConnectorTokens(client, {
    nonprofitId,
    provider: slug,
    connectorId,
    accessToken: freshAccess,
    refreshToken: typeof parsed.refresh_token === 'string' ? parsed.refresh_token : null,
    expiresIn: typeof parsed.expires_in === 'number' ? parsed.expires_in : 1800,
    extra: tokens.extra,
  });
  return freshAccess;
}

export async function resolveExecutableSpec(
  client: SupabaseClient,
  nonprofitId: string,
  connectorId: string,
  providerSlug: string,
  deps: SpecSliceDeps = {},
): Promise<ResolvedExecutableSpec> {
  const canonicalSlug = canonicalSpecSlug(providerSlug);
  const dynamicSpec =
    deps.spec ??
    (await loadDynamicConnectorSpec(client, nonprofitId, providerSlug).catch(() => null)) ??
    getBuiltinDynamicConnectorSpec(providerSlug) ??
    getBuiltinDynamicConnectorSpec(canonicalSlug);
  const spec = dynamicSpec ?? specFor(canonicalSlug) ?? specFor(providerSlug);
  if (!spec) {
    throw new Error(`No ConnectorSpec found for provider '${providerSlug}'`);
  }

  const endpointOrder =
    canonicalSlug === 'financialedge'
      ? ['accounts', 'transaction_distributions']
      : canonicalSlug === 'mailchimp'
        ? ['lists']
        : [...new Set(Object.values(spec.entities).map((e) => e.from))];

  if (endpointOrder.length === 0) {
    throw new Error(`Spec '${spec.slug}' declares no entity endpoints for chunked porting`);
  }

  if (spec.transport === 'rest_oauth') {
    const oauthSend = deps.oauthRequest ?? ((url, init) => fetchNoRedirect(url, init));
    let baseUrl = spec.baseUrl ?? STATIC_SPEC_META[canonicalSlug]?.baseUrl ?? '';
    if (canonicalSlug === 'mailchimp' && !baseUrl) {
      const tokens = await loadConnectorTokens(client, nonprofitId, 'mailchimp');
      const rawDc = asObj(tokens?.extra).dc;
      const dc = typeof rawDc === 'string' && /^[a-z0-9-]+$/i.test(rawDc) ? rawDc : '';
      if (!dc) throw new ConnectorAuthError('mailchimp', 401, 'Mailchimp data center missing');
      baseUrl = assertAllowedConnectorBaseUrl(`https://${dc}.api.mailchimp.com`).origin + '/3.0/';
    }
    assertAllowedConnectorBaseUrl(baseUrl);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (canonicalSlug === 'blackbaud' || canonicalSlug === 'financialedge') {
      const subKey = Deno.env.get('BLACKBAUD_SUBSCRIPTION_KEY') ?? '';
      if (subKey) headers['Bb-Api-Subscription-Key'] = subKey;
    }
    let calls = 0;
    const authorize: Authorize = async () => {
      calls += 1;
      const token = deps.resolveOAuthToken
        ? await deps.resolveOAuthToken(nonprofitId, canonicalSlug)
        : await refreshStandardOAuth(
            client,
            nonprofitId,
            connectorId,
            canonicalSlug,
            oauthSend,
            calls > 1,
          );
      return { Authorization: `Bearer ${token}` };
    };
    return {
      spec,
      canonicalSlug,
      baseUrl,
      headers,
      authorize,
      endpointOrder,
      request: deps.request,
    };
  }

  const meta = STATIC_SPEC_META[canonicalSlug];
  const baseUrl = spec.baseUrl ?? meta?.baseUrl ?? '';
  assertAllowedConnectorBaseUrl(baseUrl);
  const creds = deps.resolveCredentials
    ? await deps.resolveCredentials(nonprofitId, providerSlug)
    : await decryptExtraCredentials(client, nonprofitId, providerSlug);

  if (meta?.queryKeyParam) {
    const apiKey = creds[meta.queryKeyParam]?.trim();
    if (!apiKey) {
      throw new ConnectorAuthError(providerSlug, 401, `Missing ${meta.queryKeyParam}`);
    }
    const baseSend: SpecHttpSend = deps.request ?? ((u, init) => fetchGuardedRedirects(u, init));
    return {
      spec,
      canonicalSlug,
      baseUrl,
      headers: { Accept: 'application/json' },
      endpointOrder,
      request: (url, init) => {
        const parsed = new URL(url);
        parsed.searchParams.set(meta.queryKeyParam!, apiKey);
        return baseSend(parsed.toString(), init);
      },
    };
  }

  const auth = spec.auth ?? meta?.auth;
  if (!auth) {
    throw new Error(`Spec '${spec.slug}' declares no authentication strategy`);
  }
  let headers: Record<string, string>;
  try {
    headers = buildAuthHeaders(auth, creds);
  } catch (err) {
    throw new ConnectorAuthError(
      providerSlug,
      401,
      err instanceof Error ? err.message : String(err),
    );
  }
  return {
    spec,
    canonicalSlug,
    baseUrl,
    headers,
    firstPageOverride: meta?.firstPage,
    endpointOrder,
    request: deps.request,
  };
}
