/**
 * @module features/settings/giving
 */
export { GivingSettings } from './GivingSettings';
export { readGivingOrgInfo, maskStripeAccountId } from './givingModel';
export {
  readReceiptPosture,
  describeConfirmationState,
  VERIFIED_SENDER_ADDRESS,
  PLATFORM_REPLY_TO,
} from './receiptPosture';
