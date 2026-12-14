/**
 * DLP-guarded Photon Spectrum outbound iMessage delivery and active
 * `phil_conversations` thread sync for Phil Notify (Edge / Deno).
 * Pure + dependency-injected `fetchFn` and DB seam. No untyped casts, no em/en dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  type ChannelEgressDlpResult,
  resolveSafeWorkspaceLink,
  scrubTier2ChannelEgress,
} from '../philV3/channels/channelDlp.ts';

export const SPECTRUM_API_BASE = 'https://spectrum.photon.codes';
export const DEFAULT_PHOTON_LINE = '+14156954023';

const E164_PHONE_RE = /^\+[1-9]\d{6,14}$/;
const UNREGISTERED_RE =
  /not[_\s-]?registered|unregistered|not[_\s-]?imessage|no[_\s-]?imessage|user[_\s-]?not[_\s-]?found|recipient[_\s-]?unavailable/i;

export interface PhotonOutboundInput {
  readonly phone: string;
  readonly text: string;
  readonly nonprofitId?: string | null;
  readonly userId?: string | null;
  readonly hipaaOrConfidentialMode?: boolean;
  readonly workspaceLink?: string | null;
  readonly stagedActionCount?: number;
  readonly citationCount?: number;
  readonly dedupeKey?: string | null;
  readonly nowIso?: string;
}

export interface PhotonOutboundDeps {
  readonly client?: SupabaseClient | null;
  readonly fetchFn?: typeof fetch;
  readonly readEnv?: (key: string) => string | undefined;
  readonly env?: Record<string, string | undefined>;
}

export interface PhotonOutboundResult {
  readonly sent: boolean;
  readonly messageId?: string | null;
  readonly reason?: string;
  readonly scrubbedText?: string;
  readonly threadSynced?: boolean;
  readonly dlp?: ChannelEgressDlpResult;
}

export interface AppendOutboundBubbleResult {
  readonly appended: boolean;
  readonly conversationId: string | null;
  readonly reason?: string;
}

const cleanText = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const asRecord = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function readEnvValue(deps: PhotonOutboundDeps, key: string): string {
  if (deps.env) return cleanText(deps.env[key]);
  if (deps.readEnv) return cleanText(deps.readEnv(key));
  try {
    return cleanText(Deno.env.get(key));
  } catch {
    return '';
  }
}

const hasConfidentialFlag = (b: Record<string, unknown>): boolean =>
  b.hipaa_or_confidential_mode === true ||
  b.hipaaOrConfidentialMode === true ||
  b.hipaaMode === true ||
  b.confidentialMode === true;

/** Load org confidential posture from `public.nonprofits`; fails closed (`true`) on DB error. */
export async function loadNonprofitConfidentialPosture(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<boolean> {
  const orgId = cleanText(nonprofitId);
  if (!orgId) return false;
  try {
    const { data, error } = await client
      .from('nonprofits')
      .select('id, team_settings, ai_policy')
      .eq('id', orgId)
      .maybeSingle();
    if (error) return true;
    if (!data) return false;
    const r = asRecord(data);
    return [r, asRecord(r.team_settings), asRecord(r.ai_policy)].some(hasConfidentialFlag);
  } catch {
    return true;
  }
}

/** Append Phil's outbound iMessage nudge bubble onto active `phil_conversations` (fail-soft). */
export async function appendOutboundBubbleToPhilThread(
  client: SupabaseClient,
  input: { nonprofitId: string; userId: string; text: string; nowIso?: string },
): Promise<AppendOutboundBubbleResult> {
  const orgId = cleanText(input.nonprofitId);
  const uid = cleanText(input.userId);
  const content = cleanText(input.text);
  const miss = (reason: string) => ({ appended: false, conversationId: null, reason });
  if (!orgId || !uid || !content) return miss('missing_fields');
  const timestamp = cleanText(input.nowIso) || new Date().toISOString();
  const bubble = {
    role: 'assistant' as const,
    content,
    channel: 'imessage' as const,
    timestamp,
    shouldType: false,
    outboundKind: 'phil_notify' as const,
  };
  try {
    const existing = await client
      .from('phil_conversations')
      .select('id, session_title, messages')
      .eq('nonprofit_id', orgId)
      .eq('user_id', uid)
      .eq('assistant_key', 'phil')
      .is('archived_at', null)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing.error) return miss('read_failed');
    const row = asRecord(existing.data);
    const existingId = cleanText(row.id);
    if (existingId) {
      const prior = Array.isArray(row.messages) ? row.messages : [];
      const upd = await client
        .from('phil_conversations')
        .update({ messages: [...prior, bubble], updated_at: timestamp })
        .eq('id', existingId)
        .eq('nonprofit_id', orgId)
        .eq('user_id', uid);
      return upd.error ? miss('update_failed') : { appended: true, conversationId: existingId };
    }
    const createdId = crypto.randomUUID();
    const ins = await client.from('phil_conversations').insert({
      id: createdId,
      nonprofit_id: orgId,
      user_id: uid,
      assistant_key: 'phil',
      mode_key: 'phil',
      status: 'active',
      session_title: 'iMessage with Phil',
      messages: [bubble],
      updated_at: timestamp,
    });
    return ins.error ? miss('insert_failed') : { appended: true, conversationId: createdId };
  } catch {
    return miss('sync_exception');
  }
}

function resolveSpectrumBase(rawBase: string): string | null {
  try {
    const p = new URL(rawBase);
    const h = p.hostname.toLowerCase();
    return p.protocol === 'https:' && (h === 'spectrum.photon.codes' || h.endsWith('.photon.codes'))
      ? `${p.origin}${p.pathname}`.replace(/\/+$/, '')
      : null;
  } catch {
    return null;
  }
}

async function postJson(
  fn: typeof fetch,
  target: string,
  auth: string,
  body: Record<string, unknown>,
) {
  const res = await fn(target, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, ok: res.ok, payload: asRecord(await res.json().catch(() => ({}))) };
}

export const DEFAULT_IMESSAGE_GATEWAY_URL =
  'https://2n6j3l7nmoalveb375e45tiwyy0tqkci.lambda-url.us-west-2.on.aws/';

/** Send DLP-scrubbed outbound iMessage via Photon Spectrum REST API and sync `phil_conversations`. */
export async function sendPhotonOutboundImessage(
  input: PhotonOutboundInput,
  deps: PhotonOutboundDeps = {},
): Promise<PhotonOutboundResult> {
  const phone = cleanText(input.phone);
  if (!E164_PHONE_RE.test(phone)) return { sent: false, messageId: null, reason: 'invalid_phone' };
  const rawBody = cleanText(input.text);
  if (!rawBody) return { sent: false, messageId: null, reason: 'empty_text' };
  const orgId = cleanText(input.nonprofitId);
  const userId = cleanText(input.userId);
  const safeLink = resolveSafeWorkspaceLink(input.workspaceLink);
  const hipaaMode =
    typeof input.hipaaOrConfidentialMode === 'boolean'
      ? input.hipaaOrConfidentialMode
      : Boolean(
          deps.client && orgId && (await loadNonprofitConfidentialPosture(deps.client, orgId)),
        );
  const dlp = scrubTier2ChannelEgress({
    text: rawBody,
    hipaaOrConfidentialMode: hipaaMode,
    workspaceLink: safeLink,
    stagedActionCount: input.stagedActionCount,
    citationCount: input.citationCount,
  });
  const fail = (reason: string): PhotonOutboundResult => ({
    sent: false,
    messageId: null,
    reason,
    scrubbedText: dlp.text,
    dlp,
  });

  const projectId = readEnvValue(deps, 'PHOTON_PROJECT_ID');
  const secret = readEnvValue(deps, 'PHOTON_PROJECT_SECRET');
  const apiKey = readEnvValue(deps, 'PHOTON_API_KEY');
  const gwToken = readEnvValue(deps, 'PHIL_IMESSAGE_GATEWAY_TOKEN');
  const gwUrl =
    readEnvValue(deps, 'IMESSAGE_GATEWAY_URL') || (gwToken ? DEFAULT_IMESSAGE_GATEWAY_URL : '');
  const hasSpectrum = Boolean(projectId && (secret || apiKey));
  if (!hasSpectrum && !(gwToken && gwUrl)) return fail('photon_unconfigured');

  const fetchFn = deps.fetchFn ?? fetch;
  const dedupeKey = cleanText(input.dedupeKey);
  const linePhone =
    readEnvValue(deps, 'PHOTON_DEDICATED_LINE') ||
    readEnvValue(deps, 'PHOTON_LINE_PHONE') ||
    DEFAULT_PHOTON_LINE;

  let messageId: string | null = null;
  try {
    if (hasSpectrum) {
      const base = resolveSpectrumBase(
        readEnvValue(deps, 'PHOTON_SPECTRUM_API_BASE') || SPECTRUM_API_BASE,
      );
      if (!base) return fail('invalid_photon_endpoint');
      const auth = secret ? `Basic ${btoa(`${projectId}:${secret}`)}` : `Bearer ${apiKey}`;
      const ep = `${base}/projects/${encodeURIComponent(projectId)}/imessage/messages`;
      const req = {
        to: phone,
        phone,
        spaceId: `any;-;${phone}`,
        linePhone,
        content: { type: 'text', text: dlp.text },
        text: dlp.text,
        ...(dedupeKey ? { idempotencyKey: dedupeKey } : {}),
      };
      const { status, ok, payload } = await postJson(fetchFn, ep, auth, req);
      const data = asRecord(payload.data);
      const err = `${cleanText(payload.code)} ${cleanText(payload.reason)} ${cleanText(payload.message)} ${cleanText(payload.error)}`;
      if (status === 404 || status === 422 || UNREGISTERED_RE.test(err))
        return fail('not_registered');
      if (!ok || payload.ok === false || payload.sent === false) {
        return fail(cleanText(payload.reason || payload.code) || `photon_http_${status}`);
      }
      messageId = cleanText(data.messageId ?? data.id ?? payload.messageId ?? payload.id) || null;
    } else {
      const parsedGw = new URL(gwUrl);
      if (parsedGw.protocol !== 'https:') return fail('invalid_photon_endpoint');
      const req = {
        action: 'send_phil_notification',
        phone,
        text: dlp.text,
        workspaceUrl: safeLink,
        ...(dedupeKey ? { dedupKey: dedupeKey } : {}),
      };
      const { status, ok, payload } = await postJson(
        fetchFn,
        parsedGw.toString(),
        `Bearer ${gwToken}`,
        req,
      );
      if (!ok || payload.ok === false || payload.sent === false) {
        return fail(cleanText(payload.reason) || `gateway_http_${status}`);
      }
      messageId =
        cleanText(payload.messageId) || (dedupeKey ? `notify:${phone}:${dedupeKey}` : null);
    }
  } catch {
    return fail('photon_network_error');
  }
  const synced =
    deps.client && orgId && userId
      ? await appendOutboundBubbleToPhilThread(deps.client, {
          nonprofitId: orgId,
          userId,
          text: dlp.text,
          nowIso: input.nowIso,
        })
      : { appended: false };
  return { sent: true, messageId, scrubbedText: dlp.text, threadSynced: synced.appended, dlp };
}
