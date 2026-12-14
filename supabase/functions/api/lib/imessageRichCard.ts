/**
 * Server-rendered iMessage Rich Card HTML + PNG preview route (`GET /api/v1/imessage-card`).
 *
 * Because `https://mindlight.studio/dashboard?...` is a client-rendered SPA,
 * iOS Messages (`LPMetadataProvider`) otherwise sees static `index.html` and
 * shows either a raw URL or a generic homepage title. Routing iMessage action
 * and pass links through `https://mindlight.studio/api/v1/imessage-card?...`
 * serves dynamic OpenGraph tags + a live 600x315 Mind Light UI card PNG to
 * iMessage's preview bot while immediately opening the target Mind Light
 * surface when tapped by the user.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import { type ImessageCardTheme, renderImessageCardPng } from './imessageCardPng.ts';

const CANONICAL_ORIGIN = 'https://mindlight.studio';
const ALLOWED_TARGET_PREFIXES: readonly string[] = [
  '/dashboard',
  '/verify/pass/',
  '/verify-phone',
  '/donor',
  '/map',
  '/volunteer/',
  '/onboarding',
];

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeMindlightRedirectTarget(rawTarget: string | null | undefined): string {
  const fallback = `${CANONICAL_ORIGIN}/dashboard`;
  if (typeof rawTarget !== 'string') return fallback;
  const trimmed = rawTarget.trim();
  if (!trimmed || trimmed.startsWith('//') || /[\r\n\0]/.test(trimmed)) return fallback;

  let parsed: URL;
  try {
    parsed = trimmed.startsWith('/') ? new URL(trimmed, CANONICAL_ORIGIN) : new URL(trimmed);
  } catch {
    return fallback;
  }

  if (parsed.origin !== CANONICAL_ORIGIN) return fallback;
  const allowed = ALLOWED_TARGET_PREFIXES.some(
    (prefix) =>
      parsed.pathname === prefix ||
      (prefix.endsWith('/') && parsed.pathname.startsWith(prefix)) ||
      parsed.pathname.startsWith(`${prefix}/`),
  );
  if (!allowed) return fallback;
  return `${CANONICAL_ORIGIN}${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function cleanParam(val: string | null, fallback: string, maxLen: number): string {
  const trimmed = (val ?? '').replace(/[\r\n\t]+/g, ' ').trim();
  return (trimmed || fallback).slice(0, maxLen);
}

function normalizeTheme(raw: string | null): ImessageCardTheme {
  if (raw === 'emerald' || raw === 'wallet') return raw;
  return 'gold';
}

export async function handleImessageRichCardRequest(
  req: Request,
  v1Path: string,
  url: URL,
): Promise<Response | null> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return null;

  if (v1Path === '/imessage-card/preview.png') {
    const theme = normalizeTheme(url.searchParams.get('theme'));
    const badge = cleanParam(url.searchParams.get('badge'), 'MIND LIGHT', 36);
    const title = cleanParam(url.searchParams.get('title'), 'Mind Light Workspace', 56);
    const subtitle = cleanParam(url.searchParams.get('sub'), 'Tap to open in Mind Light', 48);
    const cta = cleanParam(url.searchParams.get('cta'), 'TAP TO OPEN >', 16);
    const pngBytes = await renderImessageCardPng({ theme, badge, title, subtitle, cta });
    const bodyBuffer = new Uint8Array(pngBytes.byteLength);
    bodyBuffer.set(pngBytes);
    return new Response(req.method === 'HEAD' ? null : bodyBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (v1Path !== '/imessage-card') return null;

  const safeTarget = sanitizeMindlightRedirectTarget(url.searchParams.get('to'));
  const theme = normalizeTheme(url.searchParams.get('theme'));
  const badge = cleanParam(url.searchParams.get('badge'), 'MIND LIGHT', 36);
  const title = cleanParam(url.searchParams.get('title'), 'Open Mind Light Card', 80);
  const subtitle = cleanParam(
    url.searchParams.get('sub'),
    'Tap to review and act in Mind Light',
    140,
  );
  const cta = cleanParam(url.searchParams.get('cta'), 'TAP TO OPEN >', 16);

  const imgParams = new URLSearchParams({
    theme,
    badge,
    title: title.slice(0, 56),
    sub: subtitle.slice(0, 48),
    cta,
  });
  const ogImageUrl = `${CANONICAL_ORIGIN}/api/v1/imessage-card/preview.png?${imgParams.toString()}`;

  const eTitle = escapeHtml(title);
  const eSub = escapeHtml(subtitle);
  const eBadge = escapeHtml(badge);
  const eTarget = escapeHtml(safeTarget);
  const eOgImg = escapeHtml(ogImageUrl);

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${eTitle} | Mind Light</title>
  <meta property="og:site_name" content="Mind Light" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${eTitle}" />
  <meta property="og:description" content="${eSub}" />
  <meta property="og:url" content="${eTarget}" />
  <meta property="og:image" content="${eOgImg}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="600" />
  <meta property="og:image:height" content="315" />
  <meta property="og:image:alt" content="${eTitle}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${eTitle}" />
  <meta name="twitter:description" content="${eSub}" />
  <meta name="twitter:image" content="${eOgImg}" />
  <link rel="icon" type="image/png" href="https://mindlight.studio/favicon.png" />
  <link rel="apple-touch-icon" href="https://mindlight.studio/favicon.png" />
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090a0f;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px}
    main{max-width:420px;width:100%;background:#13151e;border:1px solid #262a38;border-radius:20px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
    .eyebrow{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#d4af37;margin-bottom:8px}
    h1{font-size:20px;line-height:1.3;margin:0 0 8px}
    p{font-size:14px;line-height:1.5;color:#a1a8b8;margin:0 0 20px}
    a.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:12px;background:#d4af37;color:#090a0f;font-weight:700;font-size:14px;text-decoration:none}
    a.btn:focus-visible{outline:3px solid #f8fafc;outline-offset:3px}
  </style>
  <script>window.location.replace(${JSON.stringify(safeTarget)});</script>
</head>
<body>
  <main>
    <div class="eyebrow">${eBadge}</div>
    <h1>${eTitle}</h1>
    <p>${eSub}</p>
    <a class="btn" href="${eTarget}">Open in Mind Light</a>
  </main>
</body>
</html>`;

  return new Response(req.method === 'HEAD' ? null : html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
