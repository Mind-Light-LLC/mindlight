import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import type { DataRoomAccessGrantStatus, WarmIntroStatus } from '@features/network';
import type {
  BilateralGrantRow,
  DataRoomAccessGrantRow,
  DbError,
  FunderDataRoomRow,
  MagicPacketDbClient,
  PacketDeliveryMode,
  PacketReceiptStage,
  PartnerRoomTarget,
  RevokeSealedPacketInput,
  SealedPacketContext,
  SealedPacketReceipt,
  SendSealedPacketInput,
  SendSealedPacketResult,
  WarmIntroThreadRow,
} from './magicPacketTypes';

export * from './magicPacketTypes';
export * from './shadowClaimApi';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROOM_COLUMNS = 'nonprofit_id, status, standard_room_enabled, allowed_sections';
const BILATERAL_COLUMNS =
  'id, grantor_nonprofit_id, grantee_principal_id, relationship_kind, granted_scopes, status, expires_at';
const ACCESS_GRANT_COLUMNS =
  'id, nonprofit_id, requester_org_id, requester_org_name, access_tier, status, approved_at, revoked_at, created_at';
const THREAD_COLUMNS =
  'id, sender_org_id, target_org_name, target_email, status, subject, expires_at, created_at, updated_at';

const dbClient = (): MagicPacketDbClient => api.supabase as unknown as MagicPacketDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });
const toError = (err: DbError | null, fallback: string): Error =>
  new Error(err?.message?.trim() || fallback);

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(raw: string): Promise<string> {
  const encoded = new TextEncoder().encode(raw);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

function generateRawMagicToken(): string {
  const buf = new Uint8Array(24);
  globalThis.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function deriveReceiptStage(
  threadStatus: WarmIntroStatus,
  accessGrantStatus: DataRoomAccessGrantStatus | null,
  expiresAt: string,
  nowMs: number = Date.now(),
): PacketReceiptStage {
  if (accessGrantStatus === 'revoked') return 'revoked';
  if (threadStatus === 'expired') return 'expired';
  if (threadStatus === 'replied' || threadStatus === 'claimed') return 'replied';
  if (Date.parse(expiresAt) <= nowMs) return 'expired';
  if (threadStatus === 'opened') return 'opened';
  return 'sent';
}

function mapThreadToReceipt(
  thread: WarmIntroThreadRow,
  accessGrant: DataRoomAccessGrantRow | null,
  bilateralGrantId: string | null,
): SealedPacketReceipt {
  const deliveryMode: PacketDeliveryMode = accessGrant
    ? 'live_time_bounded_room'
    : 'frozen_pdf_snapshot';
  const stage = deriveReceiptStage(thread.status, accessGrant?.status ?? null, thread.expires_at);
  const openedOrLater =
    thread.status === 'opened' || thread.status === 'replied' || thread.status === 'claimed';
  const repliedOrLater = thread.status === 'replied' || thread.status === 'claimed';
  return {
    threadId: thread.id,
    accessGrantId: accessGrant?.id ?? null,
    bilateralGrantId,
    recipientName: thread.target_org_name,
    recipientEmail: thread.target_email,
    deliveryMode,
    stage,
    sentAt: thread.created_at,
    openedAt: openedOrLater ? thread.updated_at : null,
    repliedAt: repliedOrLater ? thread.updated_at : null,
    revokedAt: accessGrant?.revoked_at ?? null,
    expiresAt: thread.expires_at,
  };
}

export async function listSealedPacketContext(
  nonprofitId: string,
): Promise<ApiResponse<SealedPacketContext>> {
  const orgId = nonprofitId.trim();
  if (!orgId) return fail('nonprofitId is required.');

  const db = dbClient();
  const [roomRes, bilateralRes, accessRes, threadsRes] = await Promise.all([
    db
      .from<FunderDataRoomRow>('funder_data_rooms')
      .select(ROOM_COLUMNS)
      .eq('nonprofit_id', orgId)
      .is('deleted_at', null)
      .maybeSingle(),
    db
      .from<BilateralGrantRow>('bilateral_workspace_grants')
      .select(BILATERAL_COLUMNS)
      .eq('grantor_nonprofit_id', orgId)
      .eq('status', 'active')
      .is('deleted_at', null)
      .limit(50),
    db
      .from<DataRoomAccessGrantRow>('data_room_access_grants')
      .select(ACCESS_GRANT_COLUMNS)
      .eq('nonprofit_id', orgId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(100),
    db
      .from<WarmIntroThreadRow>('warm_intro_threads')
      .select(THREAD_COLUMNS)
      .eq('sender_org_id', orgId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (roomRes.error) return { data: null, error: toError(roomRes.error, 'Could not load room.') };
  if (bilateralRes.error)
    return { data: null, error: toError(bilateralRes.error, 'Could not load partner rooms.') };
  if (accessRes.error)
    return { data: null, error: toError(accessRes.error, 'Could not load access grants.') };
  if (threadsRes.error)
    return { data: null, error: toError(threadsRes.error, 'Could not load packet receipts.') };

  const accessGrants = accessRes.data ?? [];
  const bilateralGrants = bilateralRes.data ?? [];
  const partnerRooms: PartnerRoomTarget[] = bilateralGrants.map((row) => ({
    bilateralGrantId: row.id,
    granteePrincipalId: row.grantee_principal_id,
    partnerName:
      accessGrants.find((g) => g.requester_org_id === row.grantee_principal_id)
        ?.requester_org_name ?? 'Connected partner room',
    relationshipKind: row.relationship_kind,
    grantedScopes: row.granted_scopes ?? [],
    expiresAt: row.expires_at,
  }));

  const receipts = (threadsRes.data ?? []).map((thread) => {
    const matchingAccess =
      accessGrants.find(
        (g) => g.requester_org_name.toLowerCase() === thread.target_org_name.toLowerCase(),
      ) ?? null;
    const matchingBilateral = matchingAccess?.requester_org_id
      ? (bilateralGrants.find((b) => b.grantee_principal_id === matchingAccess.requester_org_id)
          ?.id ?? null)
      : null;
    return mapThreadToReceipt(thread, matchingAccess, matchingBilateral);
  });

  return {
    data: {
      nonprofitId: orgId,
      dataRoomStatus: roomRes.data?.status ?? 'draft',
      standardRoomEnabled: Boolean(roomRes.data?.standard_room_enabled),
      allowedSections: roomRes.data?.allowed_sections ?? [],
      partnerRooms,
      receipts,
    },
    error: null,
  };
}

export async function sendSealedPacket(
  input: SendSealedPacketInput,
): Promise<ApiResponse<SendSealedPacketResult>> {
  const senderOrgId = input.senderOrgId.trim();
  const recipientName = input.recipientName.trim();
  const subject = input.subject.trim();
  const messageBody = input.messageBody.trim();
  const recipientEmail = input.recipientEmail?.trim() || null;

  if (!senderOrgId) return fail('senderOrgId is required.');
  if (!recipientName) return fail('Recipient name is required.');
  if (!subject || !messageBody) return fail('Subject and cover note are required.');
  if (
    input.recipientKind === 'external_email' &&
    (!recipientEmail || !EMAIL_PATTERN.test(recipientEmail))
  ) {
    return fail('Enter a valid external recipient email address.');
  }
  if (input.recipientKind === 'partner_room' && !input.partnerGrantId?.trim()) {
    return fail('Select a connected partner room before sending.');
  }

  const expiresInDays =
    input.expiresInDays ?? (input.deliveryMode === 'live_time_bounded_room' ? 14 : 30);
  if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 90) {
    return fail('Packet expiry must be between 1 and 90 days.');
  }

  const db = dbClient();
  const authRes = await db.auth.getUser();
  const senderUserId = authRes.data.user?.id;
  if (authRes.error || !senderUserId) return fail('Sign in before sending a sealed packet.');

  const rawToken = generateRawMagicToken();
  const magicTokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000).toISOString();

  const threadRes = await db
    .from<WarmIntroThreadRow>('warm_intro_threads')
    .insert({
      sender_org_id: senderOrgId,
      sender_user_id: senderUserId,
      target_org_name: recipientName,
      target_org_type: input.recipientOrgType ?? 'foundation',
      target_ein: input.recipientEin?.trim() || null,
      target_email: recipientEmail,
      magic_token_hash: magicTokenHash,
      status: 'sent',
      subject,
      message_body: messageBody,
      expires_at: expiresAt,
    })
    .select(THREAD_COLUMNS)
    .single();
  if (threadRes.error || !threadRes.data) {
    return { data: null, error: toError(threadRes.error, 'Could not create sealed packet relay.') };
  }

  let accessGrantId: string | null = null;
  if (input.deliveryMode === 'live_time_bounded_room') {
    const accessRes = await db
      .from<DataRoomAccessGrantRow>('data_room_access_grants')
      .insert({
        nonprofit_id: senderOrgId,
        requester_org_id: input.granteePrincipalId?.trim() || null,
        requester_org_name: recipientName,
        requester_org_type: input.recipientOrgType ?? 'foundation',
        requester_ein: input.recipientEin?.trim() || null,
        verification_tier:
          input.recipientKind === 'partner_room' ? 'verified_ein_domain' : 'unclaimed_shadow',
        access_tier: input.accessTier ?? 'standard',
        grant_id: input.grantId?.trim() || null,
        status: 'approved',
        approved_by: senderUserId,
        approved_at: nowIso,
      })
      .select(ACCESS_GRANT_COLUMNS)
      .single();
    if (accessRes.error || !accessRes.data) {
      return {
        data: null,
        error: toError(accessRes.error, 'Packet thread created, but live room grant failed.'),
      };
    }
    accessGrantId = accessRes.data.id;
  }

  const bilateralGrantId = input.partnerGrantId?.trim() || null;
  if (bilateralGrantId && input.deliveryMode === 'live_time_bounded_room') {
    await db
      .from<BilateralGrantRow>('bilateral_workspace_grants')
      .update({ expires_at: expiresAt })
      .eq('id', bilateralGrantId)
      .eq('grantor_nonprofit_id', senderOrgId)
      .select(BILATERAL_COLUMNS)
      .maybeSingle();
  }

  return {
    data: {
      receipt: {
        threadId: threadRes.data.id,
        accessGrantId,
        bilateralGrantId,
        recipientName: threadRes.data.target_org_name,
        recipientEmail: threadRes.data.target_email,
        deliveryMode: input.deliveryMode,
        stage: 'sent',
        sentAt: threadRes.data.created_at,
        openedAt: null,
        repliedAt: null,
        revokedAt: null,
        expiresAt: threadRes.data.expires_at,
      },
      magicUrlPath: `/p/${rawToken}`,
    },
    error: null,
  };
}

export async function revokeSealedPacketAccess(
  input: RevokeSealedPacketInput,
): Promise<ApiResponse<{ threadId: string; stage: 'revoked'; revokedAt: string }>> {
  const nonprofitId = input.nonprofitId.trim();
  const threadId = input.threadId.trim();
  if (!nonprofitId || !threadId) return fail('nonprofitId and threadId are required.');

  const db = dbClient();
  const revokedAt = new Date().toISOString();
  const threadRes = await db
    .from<WarmIntroThreadRow>('warm_intro_threads')
    .update({ status: 'expired', expires_at: revokedAt })
    .eq('id', threadId)
    .eq('sender_org_id', nonprofitId)
    .is('deleted_at', null)
    .select(THREAD_COLUMNS)
    .single();
  if (threadRes.error || !threadRes.data) {
    return { data: null, error: toError(threadRes.error, 'Could not revoke packet link.') };
  }

  if (input.accessGrantId?.trim()) {
    const grantRes = await db
      .from<DataRoomAccessGrantRow>('data_room_access_grants')
      .update({ status: 'revoked', revoked_at: revokedAt })
      .eq('id', input.accessGrantId.trim())
      .eq('nonprofit_id', nonprofitId)
      .select(ACCESS_GRANT_COLUMNS)
      .maybeSingle();
    if (grantRes.error)
      return { data: null, error: toError(grantRes.error, 'Could not revoke data room grant.') };
  }

  if (input.bilateralGrantId?.trim()) {
    const bilateralRes = await db
      .from<BilateralGrantRow>('bilateral_workspace_grants')
      .update({ status: 'revoked', expires_at: revokedAt })
      .eq('id', input.bilateralGrantId.trim())
      .eq('grantor_nonprofit_id', nonprofitId)
      .select(BILATERAL_COLUMNS)
      .maybeSingle();
    if (bilateralRes.error)
      return { data: null, error: toError(bilateralRes.error, 'Could not revoke partner room.') };
  }

  return { data: { threadId, stage: 'revoked', revokedAt }, error: null };
}

export async function getSealedPacketStatusTrail(
  nonprofitId: string,
  threadId?: string,
): Promise<ApiResponse<SealedPacketReceipt[]>> {
  const ctx = await listSealedPacketContext(nonprofitId);
  if (ctx.error || !ctx.data) return { data: null, error: ctx.error };
  const filtered = threadId?.trim()
    ? ctx.data.receipts.filter((r) => r.threadId === threadId.trim())
    : [...ctx.data.receipts];
  return { data: filtered, error: null };
}
