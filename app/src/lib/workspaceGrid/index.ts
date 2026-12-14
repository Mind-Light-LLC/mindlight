/**
 * Shared pure face-model and deep-link primitives for workspace card grids.
 * No React, fetch, or feature-barrel imports.
 */

/** @public */
export {
  cardStateOf,
  figureLine,
  plural,
  pluralCount,
  readNotReady,
  type CardDataRead,
  type CardDataReadState,
  type CardEmptyAction,
  type CardStateOptions,
  type FaceCount,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
  type WorkspaceCardState,
} from './faceModel';

/** @public */
export {
  createTabToCardResolver,
  parseColonTabId,
  type CardDeepLinkTarget,
  type ParseColonTabIdOptions,
  type ParsedColonTabId,
  type TabToCardResolverOptions,
} from './deepLinks';
