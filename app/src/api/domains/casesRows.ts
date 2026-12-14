/**
 * Cases room row shapes: the types the card pages render and the parsers that build them
 * from PostgREST rows. Tables from supabase/migrations/20261118074855_case_management_core.sql.
 */
import { oneOf, optEmbed, optNum, optStr, reqBool, reqStr, shapeFail, type Row } from './roomRead';

export const HOUSEHOLD_RELATIONSHIPS = [
  'head',
  'spouse_partner',
  'child',
  'parent',
  'other_relative',
  'other',
] as const;
export type HouseholdRelationship = (typeof HOUSEHOLD_RELATIONSHIPS)[number];
const CONSENT_KINDS = [
  'release_of_information',
  'income_verification',
  'text_messages',
  'wallet_pass',
] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];
const CONSENT_METHODS = ['verify_link', 'paper', 'in_person', 'phone_recorded'] as const;
export type ConsentMethod = (typeof CONSENT_METHODS)[number];
export const MESSAGE_CHANNELS = ['sms', 'imessage', 'email', 'web', 'phone', 'in_person'] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];
const DELIVERY = ['recorded', 'queued', 'sent', 'delivered', 'failed', 'received'] as const;
export type MessageDeliveryStatus = (typeof DELIVERY)[number];
export const CHECKLIST_STATUSES = ['open', 'done', 'waived', 'not_applicable'] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];

export interface Household {
  id: string;
  nonprofitId: string;
  displayName: string;
  headPersonId: string | null;
  declaredSize: number | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  /** Confidential, for example domestic violence. Never gets a Wallet pass. */
  restricted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HouseholdMember {
  id: string;
  householdId: string;
  personId: string;
  /** Null when the person row is hidden from this caller. */
  displayName: string | null;
  relationship: HouseholdRelationship;
  countsTowardSize: boolean;
  joinedOn: string;
  leftOn: string | null;
}

export interface ResidentConsent {
  id: string;
  personId: string;
  householdId: string | null;
  kind: ConsentKind;
  scope: string;
  method: ConsentMethod;
  textVersion: string;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

/** A storage path or a ref object, as recorded. Never an inline file. */
export type CaseAttachmentRef = string | Readonly<Record<string, unknown>>;

export interface CaseMessage {
  id: string;
  personId: string;
  householdId: string | null;
  direction: 'inbound' | 'outbound';
  channel: MessageChannel;
  /** `neutral` is forced by the database for a confidential resident. */
  senderIdentity: 'agency' | 'neutral';
  originalText: string;
  originalLanguage: string | null;
  translatedText: string | null;
  translatedLanguage: string | null;
  attachmentRefs: CaseAttachmentRef[];
  deliveryStatus: MessageDeliveryStatus;
  sentBy: string | null;
  occurredAt: string;
}

export interface ChecklistItem {
  id: string;
  enrollmentId: string;
  programId: string;
  programName: string | null;
  personId: string;
  itemKey: string;
  label: string;
  required: boolean;
  status: ChecklistStatus;
  dueOn: string | null;
  consentId: string | null;
  receiptId: string | null;
  completedAt: string | null;
}

export interface CaseFile {
  household: Household;
  members: HouseholdMember[];
  consents: ResidentConsent[];
  checklist: ChecklistItem[];
  messages: CaseMessage[];
}

export const HOUSEHOLD_COLUMNS =
  'id, nonprofit_id, display_name, head_person_id, declared_size, city, state, postal_code, restricted, created_at, updated_at';
export const MEMBER_COLUMNS =
  'id, household_id, person_id, relationship, counts_toward_size, joined_on, left_on, people(display_name)';
export const CONSENT_COLUMNS =
  'id, person_id, household_id, consent_kind, scope, method, consent_text_version, granted_at, expires_at, revoked_at';
export const MESSAGE_COLUMNS =
  'id, person_id, household_id, direction, channel, sender_identity, original_text, original_language, translated_text, translated_language, attachment_refs, delivery_status, sent_by, occurred_at';
export const CHECKLIST_COLUMNS =
  'id, enrollment_id, program_id, person_id, item_key, label, required, status, due_on, consent_id, receipt_id, completed_at, nonprofit_programs(name)';

export function toHousehold(row: Row): Household {
  return {
    id: reqStr(row, 'id'),
    nonprofitId: reqStr(row, 'nonprofit_id'),
    displayName: reqStr(row, 'display_name'),
    headPersonId: optStr(row, 'head_person_id'),
    declaredSize: optNum(row, 'declared_size'),
    city: optStr(row, 'city'),
    state: optStr(row, 'state'),
    postalCode: optStr(row, 'postal_code'),
    restricted: reqBool(row, 'restricted'),
    createdAt: reqStr(row, 'created_at'),
    updatedAt: reqStr(row, 'updated_at'),
  };
}

export function toMember(row: Row): HouseholdMember {
  const person = optEmbed(row, 'people');
  return {
    id: reqStr(row, 'id'),
    householdId: reqStr(row, 'household_id'),
    personId: reqStr(row, 'person_id'),
    displayName: person ? optStr(person, 'display_name') : null,
    relationship: oneOf(row, 'relationship', HOUSEHOLD_RELATIONSHIPS),
    countsTowardSize: reqBool(row, 'counts_toward_size'),
    joinedOn: reqStr(row, 'joined_on'),
    leftOn: optStr(row, 'left_on'),
  };
}

export function toConsent(row: Row): ResidentConsent {
  return {
    id: reqStr(row, 'id'),
    personId: reqStr(row, 'person_id'),
    householdId: optStr(row, 'household_id'),
    kind: oneOf(row, 'consent_kind', CONSENT_KINDS),
    scope: reqStr(row, 'scope'),
    method: oneOf(row, 'method', CONSENT_METHODS),
    textVersion: reqStr(row, 'consent_text_version'),
    grantedAt: reqStr(row, 'granted_at'),
    expiresAt: optStr(row, 'expires_at'),
    revokedAt: optStr(row, 'revoked_at'),
  };
}

function isAttachmentRef(ref: unknown): ref is CaseAttachmentRef {
  return (
    typeof ref === 'string' || (typeof ref === 'object' && ref !== null && !Array.isArray(ref))
  );
}

export function toMessage(row: Row): CaseMessage {
  const refs = row.attachment_refs;
  const text = optStr(row, 'original_text');
  if (!Array.isArray(refs) || !refs.every(isAttachmentRef) || text === null) {
    return shapeFail('attachment_refs');
  }
  return {
    id: reqStr(row, 'id'),
    personId: reqStr(row, 'person_id'),
    householdId: optStr(row, 'household_id'),
    direction: oneOf(row, 'direction', ['inbound', 'outbound'] as const),
    channel: oneOf(row, 'channel', MESSAGE_CHANNELS),
    senderIdentity: oneOf(row, 'sender_identity', ['agency', 'neutral'] as const),
    originalText: text,
    originalLanguage: optStr(row, 'original_language'),
    translatedText: optStr(row, 'translated_text'),
    translatedLanguage: optStr(row, 'translated_language'),
    attachmentRefs: refs,
    deliveryStatus: oneOf(row, 'delivery_status', DELIVERY),
    sentBy: optStr(row, 'sent_by'),
    occurredAt: reqStr(row, 'occurred_at'),
  };
}

export function toChecklistItem(row: Row): ChecklistItem {
  const program = optEmbed(row, 'nonprofit_programs');
  return {
    id: reqStr(row, 'id'),
    enrollmentId: reqStr(row, 'enrollment_id'),
    programId: reqStr(row, 'program_id'),
    programName: program ? optStr(program, 'name') : null,
    personId: reqStr(row, 'person_id'),
    itemKey: reqStr(row, 'item_key'),
    label: reqStr(row, 'label'),
    required: reqBool(row, 'required'),
    status: oneOf(row, 'status', CHECKLIST_STATUSES),
    dueOn: optStr(row, 'due_on'),
    consentId: optStr(row, 'consent_id'),
    receiptId: optStr(row, 'receipt_id'),
    completedAt: optStr(row, 'completed_at'),
  };
}
