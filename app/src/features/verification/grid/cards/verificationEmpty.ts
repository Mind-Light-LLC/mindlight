import * as W from '@features/widgets';
import type { FaceModel } from './faceModel';

export function faceToCardState<Ready>(face: FaceModel<Ready>, retry: () => void): W.CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') {
    return W.emptyCardState({
      title: 'Nothing on record',
      message: face.sentence,
      action: W.tabDoor('verification', 'Open verification'),
    });
  }
  if (face.state === 'hidden') {
    return W.emptyCardState({
      title: 'Record model is off',
      message: 'Turn on the organization record to view this card.',
      action: W.settingsDoor('org-profile', 'Open organization settings'),
    });
  }
  return { status: 'ready' };
}
