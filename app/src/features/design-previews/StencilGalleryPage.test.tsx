import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CHART_VARIANTS, STENCIL_KINDS } from '@features/widgets';
import StencilGalleryPage from './StencilGalleryPage';
import { GALLERY_STATES, parseGalleryState, parseGalleryStencil } from './stencilGalleryFixtures';

function open(query: string) {
  window.history.replaceState(null, '', `/__previews/card-stencils${query}`);
  return render(<StencilGalleryPage />);
}

const cards = (root: HTMLElement) => [...root.querySelectorAll('article')];
const SIZES = 4;

describe('StencilGalleryPage', () => {
  afterEach(() => document.documentElement.removeAttribute('data-ml-scene'));

  it('draws one stencil at every size in every state, in the evening by default', () => {
    const { container } = open('?stencil=actions');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('evening');
    expect(container.querySelectorAll('section[data-stencil]')).toHaveLength(1);
    expect(cards(container)).toHaveLength(GALLERY_STATES.length * SIZES);
    const drawn = new Set(cards(container).map((card) => card.getAttribute('data-state')));
    expect(drawn).toEqual(
      new Set(['ready', 'stale', 'loading', 'empty', 'not-connected', 'error']),
    );
    expect(screen.getAllByText('Nothing is waiting on you.')).toHaveLength(SIZES);
  });

  it('says its cards are samples', () => {
    open('?stencil=figure&state=ready');
    expect(screen.getByText(/not an organization's data/)).toHaveAttribute('data-sample', 'true');
  });

  it('draws every stencil in one state, in the morning', () => {
    const { container } = open('?state=ready&scene=morning');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('morning');
    const sections = [...container.querySelectorAll('section[data-stencil]')];
    expect(sections.map((section) => section.getAttribute('data-stencil'))).toEqual([
      ...STENCIL_KINDS,
    ]);
    expect(cards(container)).toHaveLength(STENCIL_KINDS.length * SIZES);
  });

  it('draws each chart variant under the chart stencil', () => {
    const { container } = open('?stencil=chart');
    expect(cards(container)).toHaveLength((GALLERY_STATES.length + CHART_VARIANTS.length) * SIZES);
  });

  it('draws a summary face with totals and no names', () => {
    open('?stencil=roster&state=summary');
    // The 1x1 card keeps its counts by status and leaves the line out.
    expect(screen.getAllByText('Totals only.')).toHaveLength(SIZES - 1);
    expect(screen.queryByText('Maya Chen')).toBeNull();
  });

  it('reads only known stencils and states from the link', () => {
    expect(parseGalleryStencil('goal')).toBe('goal');
    expect(parseGalleryStencil('nope')).toBeNull();
    expect(parseGalleryState('stale')).toBe('stale');
    expect(parseGalleryState(null)).toBeNull();
  });
});
