import { lazy } from 'react';

// Lazy at the barrel so Navbar's static import of `isSimplifiedLandingEnabled`
// does not pull the homepage hero and swipe modules into the eager index chunk.
// eslint-disable-next-line no-restricted-syntax -- barrel-level code splitting keeps SimpleNonprofitLanding out of index.js
export const SimpleNonprofitLanding = lazy(() => import('./SimpleNonprofitLanding'));
/* eslint-disable no-restricted-syntax -- barrel-level code splitting keeps EmbeddedActualWorkspace and HeroPhoneIMessage out of index.js */
export const EmbeddedActualWorkspace = lazy(() =>
  import('./v8-landing/EmbeddedActualWorkspace').then((m) => ({
    default: m.EmbeddedActualWorkspace,
  })),
);
export const HeroPhoneIMessage = lazy(() =>
  import('./v8-landing/HeroPhoneIMessage').then((m) => ({
    default: m.HeroPhoneIMessage,
  })),
);
export const SolutionLandingPage = lazy(() =>
  import('./v8-landing/SolutionLandingPage').then((m) => ({
    default: m.SolutionLandingPage,
  })),
);
export const OpenSourceDocsPage = lazy(() =>
  import('./v8-landing/docs/OpenSourceDocsPage').then((m) => ({
    default: m.OpenSourceDocsPage,
  })),
);
/* eslint-enable no-restricted-syntax */
export type {
  NonprofitPickerProps,
  NonprofitPickerFooterContext,
} from './components/NonprofitPicker';
export { isSimplifiedLandingEnabled } from './simpleLandingFlags';
export { resolveLocalCoords, solarPosition } from './scene/environment';
