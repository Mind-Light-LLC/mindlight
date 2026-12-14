/**
 * Pure stencil model for `opportunities` (`setup` stencil).
 */
import type { SetupModel, StencilView } from '@features/widgets';
import { SUMMARY_LINE } from './faceModel';

/** Stencil model for `opportunities` (`setup`). */
export function opportunitiesSetupModel(view: StencilView, run: () => void): SetupModel {
  return {
    title: 'Open shifts',
    message:
      view.visibility === 'summary'
        ? `Role counts and sign-up link open inside Opportunities. ${SUMMARY_LINE}`
        : 'Role counts load inside this card. Open to post a shift or share your link.',
    start: { label: 'Post a shift', run },
  };
}
