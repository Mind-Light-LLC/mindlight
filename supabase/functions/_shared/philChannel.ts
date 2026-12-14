/**
 * Shared Phil channel identity and scope contract.
 *
 * Transport adapters resolve a principal here before constructing a Phil turn.
 * The model never supplies tenant, program, audience, or permission scope.
 */

export const PHIL_CHANNELS = ['web', 'sms', 'mms', 'whatsapp', 'imessage'] as const;
export type PhilChannel = (typeof PHIL_CHANNELS)[number];

export const PHIL_PERMISSIONS = [
  'workspace:read',
  'program:read',
  'evidence:propose',
  'evidence:confirm_own',
  'evidence:approve_visibility',
  'outbound:approve',
  'supporter_safe:read',
] as const;
export type PhilPermission = (typeof PHIL_PERMISSIONS)[number];

export type PhilPrincipal =
  | { kind: 'member'; id: string }
  | { kind: 'field_worker'; id: string }
  | { kind: 'supporter'; id: string };

export interface PhilActorScope {
  principal: PhilPrincipal;
  nonprofitId: string;
  programId: string | null;
  audience: 'workspace' | 'program' | 'supporter_safe';
  permissions: readonly PhilPermission[];
}

export interface PhilConversationRef {
  /** Stable, non-PII key used to resume one logical conversation. */
  key: string;
  /** Per-message id used for citations, correlation, and idempotency. */
  messageId: string;
}

export interface PhilChannelContext {
  channel: PhilChannel;
  scope: PhilActorScope;
  conversation: PhilConversationRef;
}

export interface PhilMemberAuthority {
  status: string | null;
  role: string | null;
  operatorRole: string | null;
}

const ELEVATED_ROLES = new Set(['founder', 'executive_director', 'owner', 'admin']);
const APPROVER_ROLES = new Set(['approver', 'admin', 'owner']);

function required(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${label} is required`);
  return trimmed;
}

function memberPermissions(authority: PhilMemberAuthority): readonly PhilPermission[] {
  if (authority.status !== 'active') throw new Error('Active membership is required');
  const permissions: PhilPermission[] = [
    'workspace:read',
    'program:read',
    'evidence:propose',
    'evidence:confirm_own',
  ];
  const role = (authority.role ?? '').trim().toLowerCase();
  const operatorRole = (authority.operatorRole ?? '').trim().toLowerCase();
  if (ELEVATED_ROLES.has(role) || APPROVER_ROLES.has(operatorRole)) {
    permissions.push('evidence:approve_visibility', 'outbound:approve');
  }
  return permissions;
}

/** Build scope only after the caller has verified this membership server-side. */
export function buildMemberPhilScope(args: {
  profileId: string;
  nonprofitId: string;
  programId?: string | null;
  authority: PhilMemberAuthority;
}): PhilActorScope {
  const programId = args.programId?.trim() || null;
  return {
    principal: { kind: 'member', id: required(args.profileId, 'profileId') },
    nonprofitId: required(args.nonprofitId, 'nonprofitId'),
    programId,
    audience: programId ? 'program' : 'workspace',
    permissions: memberPermissions(args.authority),
  };
}

/** Field enrollment is the identity. A phone number never enters Phil context. */
export function buildFieldWorkerPhilScope(args: {
  enrollmentId: string;
  nonprofitId: string;
  programId: string;
}): PhilActorScope {
  return {
    principal: { kind: 'field_worker', id: required(args.enrollmentId, 'enrollmentId') },
    nonprofitId: required(args.nonprofitId, 'nonprofitId'),
    programId: required(args.programId, 'programId'),
    audience: 'program',
    permissions: ['evidence:propose', 'evidence:confirm_own'],
  };
}

/** Supporters can ask only against the intentionally supporter-safe projection. */
export function buildSupporterPhilScope(args: {
  subjectId: string;
  nonprofitId: string;
  programId?: string | null;
}): PhilActorScope {
  return {
    principal: { kind: 'supporter', id: required(args.subjectId, 'subjectId') },
    nonprofitId: required(args.nonprofitId, 'nonprofitId'),
    programId: args.programId?.trim() || null,
    audience: 'supporter_safe',
    permissions: ['supporter_safe:read'],
  };
}

function assertChannelForPrincipal(channel: PhilChannel, principal: PhilPrincipal): void {
  if (!PHIL_CHANNELS.includes(channel)) throw new Error('Unsupported Phil channel');
  if (!['member', 'field_worker', 'supporter'].includes(principal.kind)) {
    throw new Error('Unsupported Phil principal kind');
  }
  // A member is identified by a signed session (web) or by a phone Twilio
  // Verify confirmed on their profile. WhatsApp and iMessage carry that same
  // phone, so each is the same authenticator on a different transport; `mms`
  // is the field channel and stays closed to members until it has its own
  // identity path.
  if (principal.kind === 'member' && !['web', 'sms', 'whatsapp', 'imessage'].includes(channel)) {
    throw new Error('Member channel identity requires web or a verified phone channel');
  }
  // Field enrollment runs through the Twilio field number (`mms-inventory`).
  // iMessage has no field intake yet, so a field worker is refused there too.
  if (principal.kind === 'field_worker' && (channel === 'web' || channel === 'imessage')) {
    throw new Error('Field worker identity requires a field messaging channel');
  }
  if (principal.kind === 'supporter' && (channel === 'web' || channel === 'mms')) {
    throw new Error('Supporter identity requires sms or whatsapp');
  }
}

/** Bind one transport message to an already-authorized actor scope. */
export function bindPhilChannelContext(args: {
  channel: PhilChannel;
  scope: PhilActorScope;
  messageId: string;
  threadId?: string | null;
}): PhilChannelContext {
  assertChannelForPrincipal(args.channel, args.scope.principal);
  const messageId = required(args.messageId, 'messageId');
  const explicitThread = args.threadId?.trim();
  return {
    channel: args.channel,
    scope: args.scope,
    conversation: {
      key: JSON.stringify([
        args.channel,
        args.scope.principal.kind,
        args.scope.nonprofitId,
        args.scope.programId,
        args.scope.principal.id,
        explicitThread || null,
      ]),
      messageId,
    },
  };
}

export function hasPhilPermission(scope: PhilActorScope, permission: PhilPermission): boolean {
  return scope.permissions.includes(permission);
}

export function samePhilScope(a: PhilActorScope, b: PhilActorScope): boolean {
  return (
    a.nonprofitId === b.nonprofitId &&
    a.programId === b.programId &&
    a.audience === b.audience &&
    a.principal.kind === b.principal.kind &&
    a.principal.id === b.principal.id
  );
}
