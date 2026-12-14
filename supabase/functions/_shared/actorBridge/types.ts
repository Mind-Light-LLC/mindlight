/**
 * Shared Edge contracts for bridging requests and signals to `projects/phil-actors`.
 * Matches the HTTP wire contract of `projects/phil-actors/src/workerHttp.ts`.
 * No `any`, no em dashes.
 */

export const PHIL_ACTORS_RUNTIME_ENABLED_ENV = 'PHIL_ACTORS_RUNTIME_ENABLED' as const;
export const PHIL_ACTORS_BASE_URL_ENV = 'PHIL_ACTORS_BASE_URL' as const;
export const PHIL_ACTORS_INGRESS_TOKEN_ENV = 'PHIL_ACTORS_INGRESS_TOKEN' as const;
export const PHIL_ACTORS_ALLOW_LOCALHOST_ENV = 'PHIL_ACTORS_ALLOW_LOCALHOST' as const;

export const ACTOR_KINDS = ['session', 'monitor', 'task', 'dreamer', 'connector'] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

export interface ActorAddress {
  kind: ActorKind;
  nonprofitId: string;
  key: string;
}

export interface ActorMessage<TType extends string = string, TPayload = Record<string, unknown>> {
  type: TType;
  payload: TPayload;
  correlationId?: string;
}

export interface ActorSignal<TType extends string = string, TPayload = Record<string, unknown>> {
  signal: TType;
  payload: TPayload;
  correlationId?: string;
}

export type StandingTaskApprovalDecision = 'approved' | 'rejected';

export interface StandingTaskApprovalSignalPayload {
  workItemId: string;
  decision: StandingTaskApprovalDecision;
  outcome?: 'approved' | 'declined';
  actingUserId: string;
  payloadSha256: string;
}

export type StandingTaskApprovalSignal = ActorSignal<
  'approval_decided',
  StandingTaskApprovalSignalPayload
>;

export interface ActorSendWireRequest {
  actorId: string;
  address: ActorAddress;
  message: ActorMessage<string, unknown>;
}

export interface ActorSignalWireRequest {
  actorId: string;
  address: ActorAddress;
  signal: ActorSignal<string, unknown>;
}

export interface ActorWireSuccessResponse<TResult = Record<string, unknown>> {
  ok: true;
  actorId: string;
  result: TResult;
}

export interface ActorWireErrorResponse {
  ok: false;
  error: string;
  message?: string;
}

export type ActorBridgeErrorCode =
  | 'runtime_disabled'
  | 'missing_config'
  | 'non_baa_host'
  | 'invalid_address'
  | 'invalid_payload'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'payload_too_large'
  | 'draining'
  | 'remote_error'
  | 'network_error'
  | 'timeout';

export class ActorBridgeError extends Error {
  override readonly name = 'ActorBridgeError';
  readonly code: ActorBridgeErrorCode;
  readonly statusCode?: number;
  readonly retryable: boolean;

  constructor(
    code: ActorBridgeErrorCode,
    message: string,
    options: { statusCode?: number; retryable?: boolean } = {},
  ) {
    super(message);
    this.code = code;
    this.statusCode = options.statusCode;
    this.retryable = options.retryable ?? false;
  }
}

export interface ActorBridgeCallOptions {
  /** When true, throws `ActorBridgeError` on disabled, misconfigured, or failed calls. */
  failClosed?: boolean;
  /** Per-call HTTP timeout in milliseconds (default 10000). */
  timeoutMs?: number;
  signal?: AbortSignal;
}

export type ActorBridgeOutcome<TResult = Record<string, unknown>> =
  | {
      ok: true;
      status: 'delivered';
      actorId: string;
      result: TResult;
    }
  | {
      ok: false;
      status: 'disabled';
      reason: 'runtime_disabled';
    }
  | {
      ok: false;
      status: 'error';
      code: ActorBridgeErrorCode;
      statusCode?: number;
      message: string;
      retryable: boolean;
    };

export interface ActorBridgeClientConfig {
  enabled?: boolean;
  baseUrl?: string;
  ingressToken?: string;
  allowLocalDev?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  readEnv?: (key: string) => string | undefined;
}

export interface ActorBridgeClient {
  isEnabled(): boolean;
  send<TResult = Record<string, unknown>>(
    target: ActorAddress | string,
    message: ActorMessage<string, unknown>,
    options?: ActorBridgeCallOptions,
  ): Promise<ActorBridgeOutcome<TResult>>;
  signal<TResult = Record<string, unknown>>(
    target: ActorAddress | string,
    signal: ActorSignal<string, unknown>,
    options?: ActorBridgeCallOptions,
  ): Promise<ActorBridgeOutcome<TResult>>;
  sendOrThrow<TResult = Record<string, unknown>>(
    target: ActorAddress | string,
    message: ActorMessage<string, unknown>,
    options?: Omit<ActorBridgeCallOptions, 'failClosed'>,
  ): Promise<{ actorId: string; result: TResult }>;
  signalOrThrow<TResult = Record<string, unknown>>(
    target: ActorAddress | string,
    signal: ActorSignal<string, unknown>,
    options?: Omit<ActorBridgeCallOptions, 'failClosed'>,
  ): Promise<{ actorId: string; result: TResult }>;
}

const KIND_SET: ReadonlySet<string> = new Set(ACTOR_KINDS);
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

export function isActorKind(value: string): value is ActorKind {
  return KIND_SET.has(value);
}

/** Formats canonical `<kind>:<nonprofitId>:<key>` actorId and validates components. */
export function formatActorId(address: ActorAddress): string {
  if (!isActorKind(address.kind)) {
    throw new ActorBridgeError('invalid_address', `invalid actor kind: ${String(address.kind)}`);
  }
  const nonprofitId = address.nonprofitId.trim();
  const key = address.key.trim();
  if (!nonprofitId || nonprofitId.includes(':') || CONTROL_CHAR_RE.test(nonprofitId)) {
    throw new ActorBridgeError(
      'invalid_address',
      'nonprofitId must be non-empty and contain no colons',
    );
  }
  if (!key || CONTROL_CHAR_RE.test(key)) {
    throw new ActorBridgeError('invalid_address', 'actor key must be non-empty');
  }
  return `${address.kind}:${nonprofitId}:${key}`;
}

/** Parses canonical `<kind>:<nonprofitId>:<key>` into a validated `ActorAddress`. */
export function parseActorId(actorId: string): ActorAddress {
  const firstColon = actorId.indexOf(':');
  if (firstColon <= 0) {
    throw new ActorBridgeError('invalid_address', `malformed actorId: ${actorId}`);
  }
  const secondColon = actorId.indexOf(':', firstColon + 1);
  if (secondColon <= firstColon + 1 || secondColon === actorId.length - 1) {
    throw new ActorBridgeError('invalid_address', `malformed actorId: ${actorId}`);
  }
  const kind = actorId.slice(0, firstColon);
  const nonprofitId = actorId.slice(firstColon + 1, secondColon);
  const key = actorId.slice(secondColon + 1);
  if (!isActorKind(kind)) {
    throw new ActorBridgeError('invalid_address', `invalid actor kind in actorId: ${kind}`);
  }
  const address: ActorAddress = { kind, nonprofitId, key };
  formatActorId(address);
  return address;
}
