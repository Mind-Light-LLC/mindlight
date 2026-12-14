/**
 * send_to_user: the single tool by which Phil reaches a person, as pure
 * contracts and a flag-gated live turn harness seam (`isSendToUserGateEnabled`).
 * The inbox step (`deliverToThread`) writes to the person's shared thread.
 * No `any`, no em dashes.
 */

export type {
  DeliveryChannel,
  DeliveryPlan,
  DeliveryStep,
  ParseResult,
  SecureInputRequest,
  SendExpects,
  SendToUserMessage,
  SkipReason,
} from './types.ts';
export { DELIVERY_CHANNELS, SEND_EXPECTS } from './types.ts';
export {
  parseSendToUserArgs,
  SEND_CAPS,
  SEND_TO_USER_TOOL,
  SEND_TO_USER_TOOL_NAME,
} from './schema.ts';
export { planDelivery, type RouteInput } from './router.ts';
export {
  APP_ORIGIN,
  blockToPlain,
  FALLBACK_CAPS,
  markdownToPlain,
  renderPlainText,
  threadLink,
} from './fallback.ts';
export { checkRunPromises, type PromiseCheck } from './promises.ts';
export {
  deliverToThread,
  threadContentFor,
  type ThreadDeliveryOutcome,
  type ThreadDeliveryReceipt,
} from './threadDelivery.ts';
export {
  FALLBACK_UNVERIFIED_USER_TEXT,
  isSendToUserGateEnabled,
  PHIL_SEND_TO_USER_GATE_ENV,
  planFallbackSendToUser,
  SEND_TO_USER_GUIDANCE,
  synthesizeFallbackSendToUser,
} from './gate.ts';
export { decideSend, type SendCheckInput } from './gate.ts';
export {
  buildPhilSendReceipt,
  buildPhilSendRow,
  digestContent,
  isExternalChannel,
  PHIL_SEND_PRINCIPAL_ID,
  PHIL_SEND_VERB,
  railFor,
  type PhilSendChannel,
  type PhilSendDoor,
  type PhilSendRail,
  type PhilSendRequest,
  type PhilSendRow,
  type SendDecision,
} from './outbox.ts';
export {
  createPhilSendOutboxFromEnv,
  createSupabasePhilSendOutboxStore,
  isPhilSendOutboxEnabled,
  PHIL_SEND_OUTBOX_ENV,
  type PhilSendOutboxStore,
  type PhilSendSettlement,
  type StoredPhilSend,
} from './outboxStore.ts';
export {
  afterResponse,
  awaitSendRecords,
  type ChannelReplyScope,
  governedDelivery,
  governedSend,
  type DeliveryStatus,
  type GovernedSendOutcome,
  recordChannelReply,
  recordInlineSend,
  sweepUnsettledPhilSends,
  type TransportResult,
  UNSETTLED_GRACE_MS,
} from './governedSend.ts';
