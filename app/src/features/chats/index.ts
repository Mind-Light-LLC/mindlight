/**
 * @module features/chats
 *
 * Phil conversation history dialog (`ChatsWindow`), opened strictly from the
 * History control inside the Phil sheet. No standalone workspace page and no
 * approval controls or approval counts live in this module (D-2026-12-09b).
 */
export { ChatsWindow, type ChatsWindowProps } from './history/ChatsWindow';
export {
  listChannelTurns,
  readTurnChannel,
  summarizeIphoneProvenance,
  TURN_CHANNELS,
  type ChannelTurn,
  type IphoneProvenance,
  type TurnChannel,
} from './conversations/turnChannel';
