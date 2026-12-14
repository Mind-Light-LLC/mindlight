/**
 * @module features/phil-inbox
 *
 * Phil's inbox (AO6): the notices his background work writes to
 * `phil_notifications`. Import only via this barrel.
 */
export { PhilInboxRailButton, type PhilInboxRailButtonProps } from './PhilInboxRailButton';
// The inbox body for Chats > Inbox and the unread count the rail badge reads.
export { usePhilInbox, philInboxQueryKey, type PhilInboxState } from './usePhilInbox';
export { deliveryLine, relativeTime, unreadCount } from './noticeModel';
export {
  APPROVALS_INBOX_CARD,
  DELIVERY_INBOX_CARD,
  INBOX_CARD_MODULES,
  INBOX_SEEDS,
  UNREAD_INBOX_CARD,
  inboxCardRegistry,
} from './inboxCardRegistry';
