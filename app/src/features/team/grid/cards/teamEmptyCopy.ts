import {
  emptyCardState,
  settingsDoor,
  tabDoor,
  type CardEmptyCopy,
  type CardState,
} from '@features/widgets';
import type { FaceModel } from './faceModel';

export const BOARD_EMPTY: CardEmptyCopy = {
  title: 'Nothing on the board',
  message: 'What Phil proposed, what waits for approval, and what the team is doing show up here.',
  action: tabDoor('team', 'Open Team'),
};

export const ROUTING_EMPTY: CardEmptyCopy = {
  title: 'No routing yet',
  message: 'Who may approve each kind of work shows up here.',
  action: tabDoor('team', 'Open Team'),
};

export const STAFF_EMPTY: CardEmptyCopy = {
  title: 'No one on the roster',
  action: tabDoor('team', 'Invite a teammate'),
};

const leadershipDoor = settingsDoor('org-profile', 'Edit in Settings');

export const LEADERSHIP_HIDDEN: CardEmptyCopy = {
  title: 'Leadership record is off',
  message: 'The chief executive and board chair show up here once the organization record is on.',
  action: leadershipDoor,
};

export function faceToCardState<Ready>(
  face: FaceModel<Ready>,
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') return emptyCardState(empty, face.sentence);
  return { status: 'ready' };
}

export function leadershipPopupCopy(face: { state: string; sentence?: string }): string {
  if (face.state === 'failed') return face.sentence ?? '';
  if (face.state === 'hidden') return LEADERSHIP_HIDDEN.message ?? '';
  return LEADERSHIP_EMPTY_CARD.message ?? '';
}

export const LEADERSHIP_EMPTY_CARD: CardEmptyCopy = {
  title: 'No seats on record',
  message: 'The chief executive and the board chair show up here once someone records them.',
  action: leadershipDoor,
};
