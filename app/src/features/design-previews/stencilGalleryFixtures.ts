/**
 * The stencil gallery's states, sizes and frame states (`/__previews/card-stencils`). The
 * sample models live in the stencilGallery*Samples files beside this one. Every name,
 * date and amount is a sample, not an organization's data.
 */
import { STENCIL_KINDS } from '@features/widgets';
import type { CardSize, CardSizeClass, CardState, StencilKind } from '@features/widgets';
import { CHART_SAMPLE } from './stencilGalleryChartSamples';
import {
  CHECKLIST_SAMPLE,
  FIGURE_SAMPLE,
  GOAL_SAMPLE,
  PIPELINE_SAMPLE,
  SETUP_SAMPLE,
} from './stencilGalleryFaceSamples';
import type { StencilSample } from './stencilGalleryFaceSamples';
import {
  ACTIONS_SAMPLE,
  CALENDAR_SAMPLE,
  FEED_SAMPLE,
  ROSTER_SAMPLE,
} from './stencilGalleryListSamples';

export { CHART_VARIANT_SAMPLES } from './stencilGalleryChartSamples';

/** The states the gallery draws each stencil in. */
export const GALLERY_STATES = [
  'ready',
  'zero',
  'stale',
  'summary',
  'loading',
  'empty',
  'not-connected',
  'error',
] as const;
export type GalleryState = (typeof GALLERY_STATES)[number];

export const GALLERY_STATE_LABEL: Record<GalleryState, string> = {
  ready: 'Ready',
  zero: 'Ready, a confirmed zero',
  stale: 'Stale',
  summary: 'Summary, totals only',
  loading: 'Loading',
  empty: 'Empty',
  'not-connected': 'Not connected',
  error: 'Could not load',
};

export interface GallerySize {
  readonly id: CardSizeClass;
  readonly size: CardSize;
}

/** Largest first, so a dense five-column grid packs the four sizes into two rows. */
export const GALLERY_SIZES: readonly GallerySize[] = [
  { id: 'large', size: { colSpan: 2, rowSpan: 2 } },
  { id: 'tall', size: { colSpan: 1, rowSpan: 2 } },
  { id: 'wide', size: { colSpan: 2, rowSpan: 1 } },
  { id: '1x1', size: { colSpan: 1, rowSpan: 1 } },
];

export const STENCIL_SAMPLES: { readonly [K in StencilKind]: StencilSample<K> } = {
  figure: FIGURE_SAMPLE,
  actions: ACTIONS_SAMPLE,
  feed: FEED_SAMPLE,
  pipeline: PIPELINE_SAMPLE,
  calendar: CALENDAR_SAMPLE,
  chart: CHART_SAMPLE,
  checklist: CHECKLIST_SAMPLE,
  roster: ROSTER_SAMPLE,
  goal: GOAL_SAMPLE,
  setup: SETUP_SAMPLE,
};

const noop = () => undefined;

/** The frame state a gallery state draws. */
export function galleryFrameState(state: GalleryState): CardState {
  switch (state) {
    case 'loading':
      return { status: 'loading' };
    case 'error':
      return { status: 'error', retry: noop };
    case 'not-connected':
      return {
        status: 'not-connected',
        source: 'your bank',
        action: { label: 'Connect your bank', onClick: noop },
      };
    case 'empty':
      return {
        status: 'empty',
        title: 'Nothing recorded yet',
        message: 'Records show here as they are added.',
        action: { label: 'Add the first one', onClick: noop },
      };
    case 'stale':
      return { status: 'ready', stale: { updated: '3 days ago', refresh: noop } };
    default:
      return { status: 'ready' };
  }
}

export function parseGalleryStencil(value: string | null): StencilKind | null {
  return STENCIL_KINDS.find((kind) => kind === value) ?? null;
}

export function parseGalleryState(value: string | null): GalleryState | null {
  return GALLERY_STATES.find((state) => state === value) ?? null;
}
