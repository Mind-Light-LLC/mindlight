/**
 * DLP-guarded Photon Spectrum outbound iMessage image/flyer delivery with
 * mandatory screen-reader `altText`, trusted-origin SSRF allowlist, confidential
 * fail-closed gate, and shareable invite-link footer (`photonOutboundMedia.ts`).
 *
 * Sibling of `photonOutbound.ts` (kept separate to preserve modular file bounds
 * and zero cross-cell conflicts).
 *
 * Deno runtime. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  buildNonprofitInviteFooter,
  type CommunityLocale,
  detectCommunityLanguage,
} from '../imessageFormsAndInvites.ts';
import {
  resolveSafeWorkspaceLink,
  scrubTier2ChannelEgress,
} from '../philV3/channels/channelDlp.ts';
import {
  appendOutboundBubbleToPhilThread,
  DEFAULT_PHOTON_LINE,
  loadNonprofitConfidentialPosture,
  type PhotonOutboundDeps,
  SPECTRUM_API_BASE,
} from './photonOutbound.ts';

const E164_PHONE_RE = /^\+[1-9]\d{6,14}$/;
const ALLOWED_MEDIA_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_MEDIA_HOSTS = new Set([
  'mindlight.studio',
  'www.mindlight.studio',
  'zdcbqrqriawuutsbambd.supabase.co',
]);
const UNREGISTERED_RE =
  /not[_\s-]?registered|unregistered|not[_\s-]?imessage|no[_\s-]?imessage|user[_\s-]?not[_\s-]?found|recipient[_\s-]?unavailable/i;

export interface PhotonOutboundMediaItem {
  /** HTTPS URL on an allowlisted Mind Light / Supabase public or signed asset host. */
  readonly mediaUrl: string;
  readonly mimeType?: string | null;
  /** Mandatory accessible image description for VoiceOver / low-bandwidth fallback. */
  readonly altText: string;
}

export interface PhotonOutboundMediaInput {
  readonly phone: string;
  readonly caption?: string | null;
  readonly media: readonly PhotonOutboundMediaItem[];
  readonly nonprofitId: string;
  readonly nonprofitName?: string | null;
  readonly nonprofitSlug?: string | null;
  readonly userId?: string | null;
  readonly locale?: string | null;
  readonly includeInviteLinks?: boolean;
  readonly hipaaOrConfidentialMode?: boolean;
  readonly workspaceLink?: string | null;
  readonly dedupeKey?: string | null;
  readonly nowIso?: string;
}

export interface PhotonOutboundMediaResult {
  readonly sent: boolean;
  readonly messageId: string | null;
  readonly reason?: string;
  readonly smsFallbackNeeded?: boolean;
  readonly scrubbedCaption?: string;
  readonly threadSynced?: boolean;
}

const clean = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function readEnv(deps: PhotonOutboundDeps, key: string): string {
  if (deps.env) return clean(deps.env[key]);
  if (deps.readEnv) return clean(deps.readEnv(key));
  try {
    return clean(Deno.env.get(key));
  } catch {
    return '';
  }
}

/** Reject private IPs, arbitrary hosts, path traversal, and private `phil-attachments` case paths. */
export function isAllowedOutboundMediaUrl(rawUrl: string): boolean {
  const trimmed = clean(rawUrl);
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!ALLOWED_MEDIA_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    if (parsed.pathname.includes('..') || parsed.pathname.includes('/phil-attachments/')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendPhotonOutboundMedia(
  input: PhotonOutboundMediaInput,
  deps: PhotonOutboundDeps = {},
): Promise<PhotonOutboundMediaResult> {
  const phone = clean(input.phone);
  if (!E164_PHONE_RE.test(phone)) {
    return { sent: false, messageId: null, reason: 'invalid_phone' };
  }
  const orgId = clean(input.nonprofitId);
  if (!orgId) {
    return { sent: false, messageId: null, reason: 'missing_nonprofit' };
  }
  if (!Array.isArray(input.media) || input.media.length === 0 || input.media.length > 4) {
    return { sent: false, messageId: null, reason: 'invalid_media_count' };
  }

  for (const item of input.media) {
    if (!isAllowedOutboundMediaUrl(item.mediaUrl)) {
      return { sent: false, messageId: null, reason: 'untrusted_media_url' };
    }
    const mime = clean(item.mimeType || 'image/png').toLowerCase();
    if (!ALLOWED_MEDIA_MIMES.has(mime)) {
      return { sent: false, messageId: null, reason: 'unsupported_media_mime' };
    }
    if (clean(item.altText).length < 3) {
      return { sent: false, messageId: null, reason: 'missing_accessible_alt_text' };
    }
  }

  const hipaaMode =
    typeof input.hipaaOrConfidentialMode === 'boolean'
      ? input.hipaaOrConfidentialMode
      : Boolean(deps.client && (await loadNonprofitConfidentialPosture(deps.client, orgId)));
  if (hipaaMode) {
    return { sent: false, messageId: null, reason: 'blocked_confidential_mode' };
  }

  const lang: CommunityLocale = detectCommunityLanguage(clean(input.caption), input.locale ?? null);
  const altLines = input.media.map((m, idx) =>
    input.media.length > 1
      ? `[Image ${idx + 1} description: ${clean(m.altText).slice(0, 180)}]`
      : `[Image description: ${clean(m.altText).slice(0, 180)}]`,
  );
  const inviteBlock =
    input.includeInviteLinks !== false && clean(input.nonprofitName)
      ? buildNonprofitInviteFooter({
          nonprofitId: orgId,
          nonprofitName: clean(input.nonprofitName),
          nonprofitSlug: input.nonprofitSlug ?? null,
          lang,
          philPhone:
            readEnv(deps, 'PHOTON_DEDICATED_LINE') ||
            readEnv(deps, 'PHOTON_LINE_PHONE') ||
            DEFAULT_PHOTON_LINE,
        })
      : '';

  const composedText = [clean(input.caption), ...altLines, inviteBlock]
    .filter((s) => s.length > 0)
    .join('\n\n');
  const safeLink = resolveSafeWorkspaceLink(input.workspaceLink);
  const dlp = scrubTier2ChannelEgress({
    text: composedText,
    hipaaOrConfidentialMode: false,
    workspaceLink: safeLink,
  });

  const projectId = readEnv(deps, 'PHOTON_PROJECT_ID');
  const secret = readEnv(deps, 'PHOTON_PROJECT_SECRET');
  const apiKey = readEnv(deps, 'PHOTON_API_KEY');
  if (!projectId || (!secret && !apiKey)) {
    return {
      sent: false,
      messageId: null,
      reason: 'photon_unconfigured',
      scrubbedCaption: dlp.text,
    };
  }

  const baseRaw = readEnv(deps, 'PHOTON_SPECTRUM_API_BASE') || SPECTRUM_API_BASE;
  let baseUrl: string;
  try {
    const parsed = new URL(baseRaw);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol !== 'https:' ||
      (host !== 'spectrum.photon.codes' && !host.endsWith('.photon.codes'))
    ) {
      return { sent: false, messageId: null, reason: 'invalid_photon_endpoint' };
    }
    baseUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return { sent: false, messageId: null, reason: 'invalid_photon_endpoint' };
  }

  const auth = secret ? `Basic ${btoa(`${projectId}:${secret}`)}` : `Bearer ${apiKey}`;
  const endpoint = `${baseUrl}/projects/${encodeURIComponent(projectId)}/imessage/messages`;
  const linePhone =
    readEnv(deps, 'PHOTON_DEDICATED_LINE') ||
    readEnv(deps, 'PHOTON_LINE_PHONE') ||
    DEFAULT_PHOTON_LINE;
  const fetchFn = deps.fetchFn ?? fetch;

  let lastMessageId: string | null = null;
  try {
    for (let i = 0; i < input.media.length; i += 1) {
      const item = input.media[i];
      const mimeType = clean(item.mimeType || 'image/png').toLowerCase();
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phone,
          phone,
          spaceId: `any;-;${phone}`,
          linePhone,
          content: {
            type: 'image',
            url: clean(item.mediaUrl),
            mimeType,
            altText: clean(item.altText).slice(0, 200),
          },
          mediaUrl: clean(item.mediaUrl),
          ...(input.dedupeKey ? { idempotencyKey: `${clean(input.dedupeKey)}:img:${i}` } : {}),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const errText = `${clean(payload.code)} ${clean(payload.reason)} ${clean(payload.message)} ${clean(payload.error)}`;
      if (res.status === 404 || res.status === 422 || UNREGISTERED_RE.test(errText)) {
        return {
          sent: false,
          messageId: null,
          reason: 'not_registered',
          smsFallbackNeeded: true,
          scrubbedCaption: dlp.text,
        };
      }
      if (!res.ok || payload.ok === false || payload.sent === false) {
        return {
          sent: false,
          messageId: null,
          reason: clean(payload.reason || payload.code) || `photon_http_${res.status}`,
          scrubbedCaption: dlp.text,
        };
      }
      const dataObj = (
        payload.data && typeof payload.data === 'object' ? payload.data : {}
      ) as Record<string, unknown>;
      lastMessageId =
        clean(dataObj.messageId ?? dataObj.id ?? payload.messageId ?? payload.id) || lastMessageId;
    }

    if (dlp.text) {
      const textRes = await fetchFn(endpoint, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phone,
          phone,
          spaceId: `any;-;${phone}`,
          linePhone,
          content: { type: 'text', text: dlp.text },
          text: dlp.text,
          ...(input.dedupeKey ? { idempotencyKey: `${clean(input.dedupeKey)}:txt` } : {}),
        }),
      });
      if (textRes.ok) {
        const textPayload = (await textRes.json().catch(() => ({}))) as Record<string, unknown>;
        lastMessageId = clean(textPayload.messageId ?? textPayload.id) || lastMessageId;
      }
    }
  } catch {
    return {
      sent: false,
      messageId: null,
      reason: 'photon_network_error',
      scrubbedCaption: dlp.text,
    };
  }

  const synced =
    deps.client && clean(input.userId)
      ? await appendOutboundBubbleToPhilThread(deps.client, {
          nonprofitId: orgId,
          userId: clean(input.userId),
          text: dlp.text,
          nowIso: input.nowIso,
        })
      : { appended: false };

  return {
    sent: true,
    messageId: lastMessageId,
    scrubbedCaption: dlp.text,
    threadSynced: synced.appended,
  };
}
