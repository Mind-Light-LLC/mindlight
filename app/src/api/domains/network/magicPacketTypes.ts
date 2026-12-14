import type {
  DataRoomAccessGrantStatus,
  DataRoomAccessTier,
  DataRoomSectionKey,
  DataRoomStatus,
  OrgStakeholderType,
  WarmIntroStatus,
} from '@features/network';

export const REDACTION_LOCK_EXCLUSIONS =
  'Excluded: individual donor PII, survivor/client identities, staff home data';

export type PacketDeliveryMode = 'frozen_pdf_snapshot' | 'live_time_bounded_room';
export type PacketReceiptStage = 'sent' | 'opened' | 'replied' | 'revoked' | 'expired';
export type PacketRecipientKind = 'partner_room' | 'external_email';

export interface PartnerRoomTarget {
  bilateralGrantId: string;
  granteePrincipalId: string;
  partnerName: string;
  relationshipKind: string;
  grantedScopes: readonly string[];
  expiresAt: string | null;
}

export interface SealedPacketReceipt {
  threadId: string;
  accessGrantId: string | null;
  bilateralGrantId: string | null;
  recipientName: string;
  recipientEmail: string | null;
  deliveryMode: PacketDeliveryMode;
  stage: PacketReceiptStage;
  sentAt: string;
  openedAt: string | null;
  repliedAt: string | null;
  revokedAt: string | null;
  expiresAt: string;
}

export interface SealedPacketContext {
  nonprofitId: string;
  dataRoomStatus: DataRoomStatus;
  standardRoomEnabled: boolean;
  allowedSections: readonly DataRoomSectionKey[];
  partnerRooms: readonly PartnerRoomTarget[];
  receipts: readonly SealedPacketReceipt[];
}

export interface SendSealedPacketInput {
  senderOrgId: string;
  recipientKind: PacketRecipientKind;
  partnerGrantId?: string | null;
  granteePrincipalId?: string | null;
  recipientName: string;
  recipientOrgType?: OrgStakeholderType;
  recipientEmail?: string | null;
  recipientEin?: string | null;
  deliveryMode: PacketDeliveryMode;
  accessTier?: DataRoomAccessTier;
  grantId?: string | null;
  subject: string;
  messageBody: string;
  expiresInDays?: number;
}

export interface SendSealedPacketResult {
  receipt: SealedPacketReceipt;
  magicUrlPath: string;
}

export interface RevokeSealedPacketInput {
  nonprofitId: string;
  threadId: string;
  accessGrantId?: string | null;
  bilateralGrantId?: string | null;
}

export interface MagicPacketCitation {
  id: string;
  label: string;
  sourceSystem: string;
  redactedSummary: string;
  verifiedAt: string;
  documentSection: string;
}

export interface MagicPacketDocumentSection {
  id: string;
  heading: string;
  body: string;
  citationIds: readonly string[];
}

export interface MagicPacketClarificationReply {
  id: string;
  authorLabel: string;
  body: string;
  citationId: string | null;
  createdAt: string;
}

export interface MagicPacketViewPayload {
  threadId: string;
  nonprofitId: string;
  nonprofitName: string;
  ein: string | null;
  packetTitle: string;
  deliveryMode: PacketDeliveryMode;
  status: WarmIntroStatus;
  sentAt: string;
  expiresAt: string;
  redactionNotice: string;
  sections: readonly MagicPacketDocumentSection[];
  citations: readonly MagicPacketCitation[];
  replies: readonly MagicPacketClarificationReply[];
  canClaimWorkspace: boolean;
}

export interface ReplyToMagicPacketInput {
  rawToken: string;
  authorName: string;
  body: string;
  citationId?: string | null;
}

export type ClaimablePrincipalKind = 'nonprofit' | 'foundation' | 'corporate';

export interface ClaimShadowMagicPacketInput {
  rawToken: string;
  principalId: string;
}

export interface ClaimShadowMagicPacketResult {
  threadId: string;
  nonprofitId: string;
  claimedPrincipalId: string;
  principalKind: ClaimablePrincipalKind;
  status: 'claimed';
  upgradedAccessGrantIds: readonly string[];
  linkedClarificationThreadId: string | null;
  claimedAt: string;
}

export interface DbError {
  message?: string;
}

export interface DbQueryResult<T> {
  data: T | null;
  error: DbError | null;
}

export interface DbFilterBuilder<T> extends PromiseLike<DbQueryResult<T[]>> {
  select(columns: string): DbFilterBuilder<T>;
  insert(values: Record<string, unknown>): DbFilterBuilder<T>;
  update(values: Record<string, unknown>): DbFilterBuilder<T>;
  eq(column: string, value: unknown): DbFilterBuilder<T>;
  in(column: string, values: readonly unknown[]): DbFilterBuilder<T>;
  is(column: string, value: null | boolean): DbFilterBuilder<T>;
  order(column: string, opts?: { ascending?: boolean }): DbFilterBuilder<T>;
  limit(count: number): Promise<DbQueryResult<T[]>>;
  single(): Promise<DbQueryResult<T>>;
  maybeSingle(): Promise<DbQueryResult<T>>;
}

export interface MagicPacketDbClient {
  from<T = Record<string, unknown>>(table: string): DbFilterBuilder<T>;
  auth: {
    getUser(): Promise<{ data: { user: { id: string } | null }; error: DbError | null }>;
  };
  functions: {
    invoke<T = unknown>(
      fnName: string,
      options: { body: Record<string, unknown> },
    ): Promise<{ data: T | null; error: DbError | null }>;
  };
}

export interface FunderDataRoomRow {
  nonprofit_id: string;
  status: DataRoomStatus;
  standard_room_enabled: boolean;
  allowed_sections: DataRoomSectionKey[] | null;
}

export interface BilateralGrantRow {
  id: string;
  grantor_nonprofit_id: string;
  grantee_principal_id: string;
  relationship_kind: string;
  granted_scopes: string[] | null;
  status: string;
  expires_at: string | null;
}

export interface DataRoomAccessGrantRow {
  id: string;
  nonprofit_id: string;
  requester_org_id: string | null;
  requester_org_name: string;
  access_tier: DataRoomAccessTier;
  status: DataRoomAccessGrantStatus;
  approved_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface WarmIntroThreadRow {
  id: string;
  sender_org_id: string;
  target_org_name: string;
  target_email: string | null;
  status: WarmIntroStatus;
  subject: string;
  expires_at: string;
  created_at: string;
  updated_at: string;
}
