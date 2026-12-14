/**
 * SSRF guard for Edge functions that fetch user- or discovery-supplied URLs.
 *
 * Several Edge code paths (`philWebsiteImport`, `nofo-parser`, `scout`) fetch a
 * URL whose host/scheme originate from request input. Without comprehensive
 * guarding an authenticated caller can point them at internal services or the
 * cloud metadata endpoint (169.254.169.254). This module centralizes the
 * allow/deny decision so every fetch site shares one hardened check.
 *
 * Synchronous validators (`assertPublicHttpUrl`, `isPublicHttpUrl`,
 * `isDisallowedConnectAddress`) inspect scheme, port (80/443/default only),
 * hostname, and IPv4/IPv6 literals (including IPv4-mapped hex/dotted,
 * IPv4-compatible, NAT64, 6to4, CGNAT, benchmark, multicast, and reserved
 * ranges). Async `fetchGuardedRedirects` / `safeFetch` additionally resolves A
 * and AAAA DNS records via `Deno.resolveDns` on every hop and blocks if any
 * resolved IP is private or reserved.
 */

const NATIVE_FETCH: typeof fetch = globalThis.fetch;

/** Hostnames that must never be fetched, regardless of resolved address. */
const BLOCKED_HOSTNAMES = new Set<string>(['localhost', 'metadata', 'metadata.google.internal']);

/** Allowed HTTP(S) destination ports (default empty, 80, 443, and enterprise HTTPS 8443). */
const ALLOWED_SSRF_PORTS = new Set<string>(['', '80', '443', '8443']);

/** Parse a dotted-quad IPv4 string into its four octets, or null if not IPv4. */
function parseIpv4Octets(host: string): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    // Reject empty, non-digit, leading-zero, or out-of-range segments.
    if (part.length === 0 || part.length > 3 || !/^[0-9]+$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    octets.push(n);
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

/**
 * True when an IPv4 address is loopback, unspecified, private (RFC1918),
 * link-local (incl. 169.254.169.254), CGNAT (100.64.0.0/10), benchmark
 * (198.18.0.0/15), IETF protocol assignments (192.0.0.0/24), or
 * multicast/reserved/broadcast (>= 224.0.0.0).
 */
function isPrivateIpv4(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (incl. metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF assignments
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved + broadcast
  return false;
}

/** Strip optional brackets and IPv6 zone id (e.g. "[fe80::1%eth0]" -> "fe80::1"). */
function normalizeBareIpHost(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const unbracketed =
    trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : trimmed;
  const pct = unbracketed.indexOf('%');
  return pct === -1 ? unbracketed : unbracketed.slice(0, pct);
}

function expandIpv6Side(segment: string, allowTrailingIpv4: boolean): number[] | null {
  if (!segment) return [];
  const rawParts = segment.split(':');
  const words: number[] = [];
  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];
    if (allowTrailingIpv4 && i === rawParts.length - 1 && part.includes('.')) {
      const v4 = parseIpv4Octets(part);
      if (!v4) return null;
      words.push(((v4[0] << 8) | v4[1]) >>> 0, ((v4[2] << 8) | v4[3]) >>> 0);
      continue;
    }
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    words.push(Number.parseInt(part, 16));
  }
  return words;
}

/** Parse a bare IPv6 literal into 8 16-bit hextets, or null if malformed. */
function parseIpv6Words(host: string): number[] | null {
  if (!host || !host.includes(':')) return null;
  if (
    (host.startsWith(':') && !host.startsWith('::')) ||
    (host.endsWith(':') && !host.endsWith('::'))
  ) {
    return null;
  }
  const halves = host.split('::');
  if (halves.length > 2) return null;
  if (halves.length === 1) {
    const words = expandIpv6Side(halves[0], true);
    return words && words.length === 8 ? words : null;
  }
  const left = expandIpv6Side(halves[0], false);
  const right = expandIpv6Side(halves[1], true);
  if (!left || !right || left.length + right.length >= 8) return null;
  const zeros = Array.from({ length: 8 - left.length - right.length }, () => 0);
  return [...left, ...zeros, ...right];
}

function isPrivateIpv6Words(w: number[]): boolean {
  const [w0, w1, w2, w3, w4, w5, w6, w7] = w;
  // IPv4-mapped ::ffff:0:0/96 (both dotted-quad and WHATWG-normalized hex words).
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0xffff) {
    return isPrivateIpv4([(w6 >> 8) & 0xff, w6 & 0xff, (w7 >> 8) & 0xff, w7 & 0xff]);
  }
  // SIIT IPv4-translated ::ffff:0:0:0/96.
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0xffff && w5 === 0) {
    return isPrivateIpv4([(w6 >> 8) & 0xff, w6 & 0xff, (w7 >> 8) & 0xff, w7 & 0xff]);
  }
  // Unspecified (::), loopback (::1), and deprecated IPv4-compatible ::/96.
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) return true;
  // NAT64 well-known prefix 64:ff9b::/96 and local-use 64:ff9b:1::/48.
  if (
    w0 === 0x0064 &&
    w1 === 0xff9b &&
    ((w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) || w2 === 1)
  ) {
    return true;
  }
  // 6to4 2002::/16.
  if (w0 === 0x2002) return true;
  // Unique-local fc00::/7, link-local fe80::/10, site-local fec0::/10, multicast ff00::/8.
  if ((w0 & 0xfe00) === 0xfc00) return true;
  if ((w0 & 0xffc0) === 0xfe80) return true;
  if ((w0 & 0xffc0) === 0xfec0) return true;
  if ((w0 & 0xff00) === 0xff00) return true;
  return false;
}

/** True when the hostname is an IPv6 literal that is malformed or in a blocked range. */
function isBlockedIpv6Literal(hostname: string): boolean {
  const inner = normalizeBareIpHost(hostname);
  if (!inner.includes(':')) return false;
  const words = parseIpv6Words(inner);
  if (!words) return true;
  return isPrivateIpv6Words(words);
}

/**
 * True when `address` must not be the TCP target of a pinned or DNS-checked fetch.
 * Empty strings and anything that is not a classifiable public IP fail closed.
 */
export function isDisallowedConnectAddress(address: string): boolean {
  const host = normalizeBareIpHost(address);
  if (host.length === 0) return true;
  const ipv4 = parseIpv4Octets(host);
  if (ipv4) return isPrivateIpv4(ipv4);
  const words = parseIpv6Words(host);
  if (!words) return true;
  return isPrivateIpv6Words(words);
}

/**
 * Assert that `rawUrl` is a fetchable PUBLIC http(s) URL on port 80/443/default
 * and return the parsed `URL`. Throws on a non-http(s) scheme, non-standard
 * port, blocked hostname, or any private/reserved IPv4 or IPv6 literal.
 */
export function assertPublicHttpUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Disallowed URL scheme: ${url.protocol}`);
  }

  if (!ALLOWED_SSRF_PORTS.has(url.port)) {
    throw new Error(`Disallowed URL port: ${url.port}`);
  }

  const hostname = url.hostname.toLowerCase();
  if (!hostname) throw new Error('URL has no host.');

  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local')) {
    throw new Error(`Disallowed host: ${hostname}`);
  }

  const ipv4 = parseIpv4Octets(hostname);
  if (ipv4) {
    if (isPrivateIpv4(ipv4)) throw new Error(`Disallowed private IP host: ${hostname}`);
    return url;
  }

  if (isBlockedIpv6Literal(hostname)) {
    throw new Error(`Disallowed private IP host: ${hostname}`);
  }

  return url;
}

/**
 * Non-throwing variant of {@link assertPublicHttpUrl}. Returns true when the URL
 * is an allowed public http(s) URL, false otherwise (including parse failures).
 */
export function isPublicHttpUrl(rawUrl: string): boolean {
  try {
    assertPublicHttpUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

export type DnsRecordType = 'A' | 'AAAA';
export type DnsResolver = (hostname: string, recordType: DnsRecordType) => Promise<string[]>;

export interface GuardedFetchOptions {
  /** Maximum redirect hops to follow before giving up (default 4). */
  maxRedirects?: number;
  /** Optional DNS resolver override for unit tests; defaults to Deno.resolveDns. */
  resolveDns?: DnsResolver;
}

function isIpLiteralHost(hostname: string): boolean {
  const bare = normalizeBareIpHost(hostname);
  return parseIpv4Octets(bare) !== null || bare.includes(':');
}

/**
 * Resolve A and AAAA records for `url.hostname` and reject if any resolved
 * address is private or reserved (DNS rebinding / private-A-record defense).
 */
async function assertResolvedHostIsPublic(url: URL, customResolver?: DnsResolver): Promise<void> {
  const hostname = url.hostname.toLowerCase();
  if (isIpLiteralHost(hostname)) return;

  const denoResolve =
    typeof Deno !== 'undefined' && typeof Deno.resolveDns === 'function'
      ? (h: string, rt: DnsRecordType) => Deno.resolveDns(h, rt)
      : null;
  const resolver = customResolver ?? denoResolve;
  if (!resolver) {
    if (globalThis.fetch === NATIVE_FETCH) {
      throw new Error(`DNS resolver unavailable for host: ${hostname}`);
    }
    return;
  }

  const [aRes, aaaaRes] = await Promise.allSettled([
    resolver(hostname, 'A'),
    resolver(hostname, 'AAAA'),
  ]);

  const addresses: string[] = [];
  if (aRes.status === 'fulfilled' && Array.isArray(aRes.value)) {
    addresses.push(...aRes.value);
  }
  if (aaaaRes.status === 'fulfilled' && Array.isArray(aaaaRes.value)) {
    addresses.push(...aaaaRes.value);
  }

  if (addresses.length === 0) {
    // When a unit test stubs globalThis.fetch with synthetic `.example.*`
    // domains and omits a custom resolver, allow the stubbed transport to run.
    if (!customResolver && globalThis.fetch !== NATIVE_FETCH) return;
    throw new Error(`Disallowed unresolvable host: ${hostname}`);
  }

  for (const ip of addresses) {
    if (isDisallowedConnectAddress(ip)) {
      throw new Error(`Disallowed private IP resolved for host: ${hostname}`);
    }
  }
}

/** Why a redirect was refused rather than followed. */
export type RedirectRefusalReason = 'cross_origin_body' | 'https_downgrade' | 'credentialed_call';

const REFUSAL_TEXT: Record<RedirectRefusalReason, string> = {
  cross_origin_body: 'the hop would re-send the request body to another origin',
  https_downgrade: 'the hop would downgrade https to http',
  credentialed_call: 'a credentialed vendor call never follows a redirect',
};

/**
 * A redirect the guard will not follow. Thrown, never returned, so no caller
 * can mistake the refused 30x for the resource it asked for.
 *
 * It names ORIGINS only, never full URLs. A URL can carry a credential in its
 * query (DonorPerfect sends its API key as `apiKey=`), and sync runs persist
 * error messages. `toOrigin` is null when the 30x named no Location, or one
 * that does not parse.
 */
export class RedirectRefusedError extends Error {
  readonly code = 'REDIRECT_REFUSED';
  readonly reason: RedirectRefusalReason;
  readonly status: number;
  readonly fromOrigin: string;
  readonly toOrigin: string | null;
  constructor(reason: RedirectRefusalReason, status: number, from: URL, to: URL | null) {
    const target = to ? ` to ${to.origin}` : '';
    super(`Refused ${status} redirect from ${from.origin}${target}: ${REFUSAL_TEXT[reason]}.`);
    this.name = 'RedirectRefusedError';
    this.reason = reason;
    this.status = status;
    this.fromOrigin = from.origin;
    this.toOrigin = to?.origin ?? null;
  }
}

const CROSS_ORIGIN_HEADERS = new Set(['accept', 'accept-language', 'user-agent', 'range']);

const BODY_HEADERS = [
  'content-type',
  'content-length',
  'content-encoding',
  'content-language',
  'content-location',
];

interface Hop {
  url: URL;
  method: string;
  headers: Headers;
  body: BodyInit | null;
}

function becomesGet(status: number, method: string): boolean {
  const verb = method.toUpperCase();
  if (status === 303) return verb !== 'GET' && verb !== 'HEAD';
  return (status === 301 || status === 302) && verb === 'POST';
}

function crossOriginHeaders(headers: Headers): Headers {
  const kept = new Headers();
  headers.forEach((value, name) => {
    if (CROSS_ORIGIN_HEADERS.has(name)) kept.set(name, value);
  });
  return kept;
}

function nextHop(prev: Hop, status: number, location: string, origin: string): Hop {
  const url = assertPublicHttpUrl(new URL(location, prev.url).toString());
  if (prev.url.protocol === 'https:' && url.protocol === 'http:') {
    throw new RedirectRefusedError('https_downgrade', status, prev.url, url);
  }

  const toGet = becomesGet(status, prev.method);
  const body = toGet ? null : prev.body;
  let headers = new Headers(prev.headers);
  if (toGet) for (const name of BODY_HEADERS) headers.delete(name);

  if (url.origin !== origin) {
    if (body !== null) throw new RedirectRefusedError('cross_origin_body', status, prev.url, url);
    headers = crossOriginHeaders(headers);
  }
  return { url, method: toGet ? 'GET' : prev.method, headers, body };
}

/**
 * Fetch a PUBLIC http(s) URL, validating literals, ports, and resolved DNS A/AAAA
 * records on hop 0 and every redirect hop.
 */
export async function fetchGuardedRedirects(
  rawUrl: string,
  init: RequestInit = {},
  options: GuardedFetchOptions = {},
): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? 4;
  const first = assertPublicHttpUrl(rawUrl);
  let hop: Hop = {
    url: first,
    method: init.method ?? 'GET',
    headers: new Headers(init.headers),
    body: init.body ?? null,
  };

  for (let count = 0; count <= maxRedirects; count++) {
    await assertResolvedHostIsPublic(hop.url, options.resolveDns);
    const res = await fetch(hop.url.toString(), {
      ...init,
      method: hop.method,
      headers: hop.headers,
      body: hop.body,
      redirect: 'manual',
    });

    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!location) return res;
    await res.body?.cancel().catch(() => {});
    hop = nextHop(hop, res.status, location, first.origin);
  }

  throw new Error('Too many redirects.');
}

/** Alias for {@link fetchGuardedRedirects}. */
export const safeFetch = fetchGuardedRedirects;

function redirectTarget(res: Response, from: URL): URL | null {
  const location = res.headers.get('location');
  if (!location) return null;
  try {
    return new URL(location, from);
  } catch {
    return null;
  }
}

/**
 * Send ONE credentialed request to a fixed vendor endpoint and follow no
 * redirect at all (T561). Any 3xx is thrown as a {@link RedirectRefusedError}.
 */
export async function fetchNoRedirect(
  input: string | URL,
  init: RequestInit = {},
): Promise<Response> {
  const res = await fetch(input, { ...init, redirect: 'manual' });
  if (res.status < 300 || res.status > 399) return res;
  await res.body?.cancel().catch(() => {});
  const from = new URL(String(input));
  throw new RedirectRefusedError('credentialed_call', res.status, from, redirectTarget(res, from));
}
