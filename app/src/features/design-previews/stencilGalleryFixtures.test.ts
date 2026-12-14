import { describe, expect, it } from 'vitest';
import { CHART_VARIANTS, STENCIL_KINDS } from '@features/widgets';
import {
  CHART_VARIANT_SAMPLES,
  GALLERY_SIZES,
  GALLERY_STATE_LABEL,
  GALLERY_STATES,
  STENCIL_SAMPLES,
  galleryFrameState,
  parseGalleryState,
  parseGalleryStencil,
} from './stencilGalleryFixtures';

describe('stencilGalleryFixtures', () => {
  it('defines all 8 gallery states with matching non-empty labels', () => {
    expect(GALLERY_STATES).toEqual([
      'ready',
      'zero',
      'stale',
      'summary',
      'loading',
      'empty',
      'not-connected',
      'error',
    ]);
    expect(Object.keys(GALLERY_STATE_LABEL)).toEqual([...GALLERY_STATES]);
    for (const state of GALLERY_STATES) {
      expect(GALLERY_STATE_LABEL[state].length).toBeGreaterThan(0);
    }
  });

  it('defines the 4 gallery sizes ordered from largest area to 1x1', () => {
    expect(GALLERY_SIZES).toEqual([
      { id: 'large', size: { colSpan: 2, rowSpan: 2 } },
      { id: 'tall', size: { colSpan: 1, rowSpan: 2 } },
      { id: 'wide', size: { colSpan: 2, rowSpan: 1 } },
      { id: '1x1', size: { colSpan: 1, rowSpan: 1 } },
    ]);
    for (let i = 0; i < GALLERY_SIZES.length; i += 1) {
      const { colSpan, rowSpan } = GALLERY_SIZES[i].size;
      expect(Number.isInteger(colSpan) && colSpan > 0).toBe(true);
      expect(Number.isInteger(rowSpan) && rowSpan > 0).toBe(true);
      if (i > 0) {
        const prev = GALLERY_SIZES[i - 1].size;
        expect(prev.colSpan * prev.rowSpan).toBeGreaterThanOrEqual(colSpan * rowSpan);
      }
    }
  });

  it('registers all 10 stencils in STENCIL_SAMPLES and re-exports all 8 chart variants', () => {
    expect(Object.keys(STENCIL_SAMPLES).sort()).toEqual([...STENCIL_KINDS].sort());
    for (const kind of STENCIL_KINDS) {
      const sample = STENCIL_SAMPLES[kind];
      expect(sample.title.length).toBeGreaterThan(0);
      expect(sample.purpose.length).toBeGreaterThan(0);
      expect(sample.page.length).toBeGreaterThan(0);
      expect(sample.icon).toBeTruthy();
      expect(sample.ready).toBeDefined();
      expect(sample.zero).toBeDefined();
    }
    expect(Object.keys(CHART_VARIANT_SAMPLES).sort()).toEqual([...CHART_VARIANTS].sort());
  });

  it('maps every gallery state to its CardState and provides safe callbacks', () => {
    expect(galleryFrameState('loading')).toEqual({ status: 'loading' });

    const errorState = galleryFrameState('error');
    expect(errorState.status).toBe('error');
    if (errorState.status === 'error') {
      expect(() => errorState.retry?.()).not.toThrow();
      expect(errorState.retry?.()).toBeUndefined();
    }

    const notConnected = galleryFrameState('not-connected');
    expect(notConnected.status).toBe('not-connected');
    if (notConnected.status === 'not-connected') {
      expect(notConnected.source).toBe('your bank');
      expect(notConnected.action?.label).toBe('Connect your bank');
      expect(() => notConnected.action?.onClick()).not.toThrow();
      expect(notConnected.action?.onClick()).toBeUndefined();
    }

    const emptyState = galleryFrameState('empty');
    expect(emptyState.status).toBe('empty');
    if (emptyState.status === 'empty') {
      expect(emptyState.title.length).toBeGreaterThan(0);
      expect(emptyState.message.length).toBeGreaterThan(0);
      expect(emptyState.action?.label.length ?? 0).toBeGreaterThan(0);
      expect(() => emptyState.action?.onClick()).not.toThrow();
      expect(emptyState.action?.onClick()).toBeUndefined();
    }

    const staleState = galleryFrameState('stale');
    expect(staleState.status).toBe('ready');
    if (staleState.status === 'ready') {
      expect(staleState.stale?.updated).toBe('3 days ago');
      expect(() => staleState.stale?.refresh?.()).not.toThrow();
      expect(staleState.stale?.refresh?.()).toBeUndefined();
    }

    for (const readyLike of ['ready', 'zero', 'summary'] as const) {
      const state = galleryFrameState(readyLike);
      expect(state).toEqual({ status: 'ready' });
      expect('stale' in state).toBe(false);
    }
  });

  it('parses known stencils and states strictly and rejects invalid values', () => {
    for (const kind of STENCIL_KINDS) {
      expect(parseGalleryStencil(kind)).toBe(kind);
    }
    for (const state of GALLERY_STATES) {
      expect(parseGalleryState(state)).toBe(state);
    }

    for (const bad of [null, '', 'nope', 'Figure', 'READY', ' figure', 'ready ']) {
      expect(parseGalleryStencil(bad)).toBeNull();
      expect(parseGalleryState(bad)).toBeNull();
    }
  });
});
