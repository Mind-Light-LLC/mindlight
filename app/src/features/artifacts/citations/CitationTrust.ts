/**
 * @module features/artifacts/citations/CitationTrust
 *
 * The TipTap extension that installs the trust view.
 *
 * Separate from `CitationMark` on purpose. The mark is the data: it must load
 * anywhere a document is parsed, including a read-only render or an export
 * pipeline that has no interest in highlighting. The trust view is a reading
 * aid for the editor. Bundling them would force every consumer of the document
 * to carry a decoration plugin it never shows.
 */

import { Extension } from '@tiptap/core';
// The extension owns its rendering contract: the decorations it adds are
// meaningless without these classes, so installing the extension is what pulls
// the stylesheet in. Importing it from a consuming component instead would let
// somebody install the trust view and get invisible highlighting.
import './citationTrust.css';
import {
  citationTrustPlugin,
  setCitationTrustEnabled,
  citationTrustState,
} from './citationTrustPlugin';

export interface CitationTrustOptions {
  /** Whether the highlighting starts visible. */
  defaultEnabled: boolean;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    citationTrust: {
      /** Show or hide the trust highlighting. */
      setCitationTrust: (enabled: boolean) => ReturnType;
      /** Flip it. */
      toggleCitationTrust: () => ReturnType;
    };
  }
}

export const CitationTrust = Extension.create<CitationTrustOptions>({
  name: 'citationTrust',

  addOptions() {
    return { defaultEnabled: true };
  },

  addProseMirrorPlugins() {
    return [citationTrustPlugin(this.options.defaultEnabled)];
  },

  addCommands() {
    return {
      setCitationTrust:
        (enabled) =>
        ({ state, dispatch }) => {
          // `dispatch` is absent when TipTap is only probing whether the command
          // CAN run (the `can()` chain), so this must report true without acting.
          if (dispatch) dispatch(setCitationTrustEnabled(state.tr, enabled));
          return true;
        },

      toggleCitationTrust:
        () =>
        ({ state, dispatch }) => {
          const current = citationTrustState(state)?.enabled ?? false;
          if (dispatch) dispatch(setCitationTrustEnabled(state.tr, !current));
          return true;
        },
    };
  },
});
