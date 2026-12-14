/**
 * Barrel for the Edge-to-Phil-Actors HTTP bridge (`_shared/actorBridge`).
 * No `any`, no em dashes.
 */

export {
  ACTOR_KINDS,
  type ActorAddress,
  type ActorBridgeCallOptions,
  type ActorBridgeClient,
  type ActorBridgeClientConfig,
  ActorBridgeError,
  type ActorBridgeErrorCode,
  type ActorBridgeOutcome,
  type ActorKind,
  type ActorMessage,
  type ActorSendWireRequest,
  type ActorSignal,
  type ActorSignalWireRequest,
  type ActorWireErrorResponse,
  type ActorWireSuccessResponse,
  formatActorId,
  isActorKind,
  parseActorId,
  PHIL_ACTORS_ALLOW_LOCALHOST_ENV,
  PHIL_ACTORS_BASE_URL_ENV,
  PHIL_ACTORS_INGRESS_TOKEN_ENV,
  PHIL_ACTORS_RUNTIME_ENABLED_ENV,
  type StandingTaskApprovalDecision,
  type StandingTaskApprovalSignal,
  type StandingTaskApprovalSignalPayload,
} from './types.ts';
export {
  computeActorPayloadSha256,
  createActorBridgeClient,
  DEFAULT_ACTOR_BRIDGE_TIMEOUT_MS,
  isActorRuntimeEnabled,
  isLocalDevEnvironment,
  readEnvSafe,
  validateActorBaseUrl,
} from './client.ts';
export {
  buildStandingTaskApprovalSignal,
  type StandingTaskDecisionPhase,
  type StandingTaskWakeSignalInput,
} from './standingTaskSignal.ts';
export {
  ACTOR_WAKE_JOB_TYPE,
  type AppendMemoryLogInput,
  createLiveMemoryCurrentsStore,
  createLiveMonitorWatchSource,
  enqueueActorWakeJob,
  type EnqueueActorWakeJobInput,
  type EnqueueActorWakeJobResult,
  type LiveFilterQuery,
  type LiveMemoryCurrentsStore,
  type LiveQueryResult,
  type LiveSingleChain,
  type LiveStoresDbClient,
  loadLiveOrgGuardrails,
} from './liveStores.ts';
