/**
 * Visual iMessage Rich Card URL builders (`https://mindlight.studio/api/v1/imessage-card`).
 *
 * Wraps Mind Light workspace and Wallet Pass deep links in the server-rendered
 * OpenGraph + PNG card endpoint so iOS Messages (`LPMetadataProvider`) renders
 * a branded obsidian/gold/emerald UI card instead of a raw query-string URL.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

export type ImessageRichCardTheme = 'gold' | 'emerald' | 'wallet';

export interface BuildImessageRichCardUrlOptions {
  readonly targetUrl: string;
  readonly title: string;
  readonly subtitle: string;
  readonly badge?: string;
  readonly cta?: string;
  readonly theme?: ImessageRichCardTheme;
}

const CANONICAL_ORIGIN = 'https://mindlight.studio';

function compact(text: string, maxLen: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildImessageRichCardUrl(opts: BuildImessageRichCardUrlOptions): string {
  const params = new URLSearchParams({
    to: opts.targetUrl,
    theme: opts.theme ?? 'gold',
    badge: compact(opts.badge ?? 'MIND LIGHT', 36),
    title: compact(opts.title, 80),
    sub: compact(opts.subtitle, 140),
    cta: compact(opts.cta ?? 'TAP TO OPEN >', 16),
  });
  return `${CANONICAL_ORIGIN}/api/v1/imessage-card?${params.toString()}`;
}

export function buildWalletPassViewUrl(
  serial: string,
  platform: 'apple' | 'google' = 'apple',
): string {
  const cleanPlatform = platform === 'google' ? 'google' : 'apple';
  return `${CANONICAL_ORIGIN}/verify/pass/${cleanPlatform}/${encodeURIComponent(serial.trim())}`;
}

export function buildWalletPassImessageCardUrl(opts: {
  readonly serial: string;
  readonly organizationName: string;
  readonly holderName: string;
  readonly programs?: readonly string[];
  readonly goodThrough?: string;
  readonly platform?: 'apple' | 'google';
}): string {
  const targetUrl = buildWalletPassViewUrl(opts.serial, opts.platform ?? 'apple');
  const progSummary =
    opts.programs && opts.programs.length > 0
      ? opts.programs.slice(0, 2).join(', ')
      : 'Verified Pass';
  const goodPart = opts.goodThrough ? ` · Valid thru ${opts.goodThrough}` : '';
  return buildImessageRichCardUrl({
    targetUrl,
    theme: 'wallet',
    badge: 'MIND LIGHT WALLET PASS',
    title: `${opts.holderName} · ${opts.organizationName}`,
    subtitle: `${progSummary}${goodPart} · Tap for QR & Wallet`,
    cta: 'OPEN PASS >',
  });
}
