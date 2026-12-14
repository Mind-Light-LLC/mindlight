import { describe, expect, it, vi } from 'vitest';
import type { StencilView } from '@features/widgets';
import { readOf } from '../data/eventsPageData';
import { eventsPageFixture, FIXTURE_NOW, OPEN_HOUSE, SHOWCASE } from '../data/eventsPageFixture';
import {
  COLLATERAL_EMPTY,
  COLLATERAL_PIECES,
  collateralFace,
  collateralSetupModel,
} from './collateralFace';

const FULL_LARGE: StencilView = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
};
const SUMMARY_LARGE: StencilView = { ...FULL_LARGE, visibility: 'summary' };

const face = (
  overrides = {},
  size: Parameters<typeof collateralFace>[1] = 'wide',
  now = FIXTURE_NOW,
) => collateralFace(eventsPageFixture(overrides), size, now);

describe('collateralFace', () => {
  it('names the next event print kit and the letterhead on file', () => {
    expect(face()).toEqual({
      state: 'ready',
      eventId: SHOWCASE,
      eventTitle: 'Spring Apprentice Showcase and Benefit',
      eventDate: 'Dec 1',
      headline: 'Print kit for Spring Apprentice Showcase and Benefit',
      letterheadLine: 'Harbor Civic Arts · EIN 95-0000000',
      pieces: [...COLLATERAL_PIECES],
    });
    expect(face({}, '1x1')).toMatchObject({ pieces: [] });
  });

  it('says plainly when letterhead fields are missing instead of inventing them', () => {
    expect(face({ letterhead: { name: 'Harbor Civic Arts', ein: null } })).toMatchObject({
      letterheadLine: 'Harbor Civic Arts · EIN not on file in Settings',
    });
    expect(face({ letterhead: { name: null, ein: null } })).toMatchObject({
      letterheadLine: 'Organization name and EIN are not on file in Settings.',
    });
  });

  it('falls back to the latest past event when none are upcoming, and empties with no events', () => {
    const pastOnly = eventsPageFixture().events.filter((e) => e.id === OPEN_HOUSE);
    expect(face({ events: pastOnly }, 'wide', new Date(2027, 0, 5, 9))).toMatchObject({
      state: 'ready',
      eventId: OPEN_HOUSE,
      eventDate: 'Oct 10',
    });
    expect(face({ events: [] })).toEqual({ state: 'empty', sentence: COLLATERAL_EMPTY });
  });

  it('is loading or failed when the workspace events read is not ready', () => {
    const reads = eventsPageFixture().reads;
    expect(face({ reads: { ...reads, workspace: readOf(true, null) } })).toEqual({
      state: 'loading',
    });
    expect(face({ reads: { ...reads, workspace: readOf(false, 'offline') } })).toEqual({
      state: 'failed',
      sentence: 'Could not load your events.',
    });
  });
});

describe('collateralSetupModel', () => {
  it('builds SetupModel with steps, solid start action, and hides event/EIN at summary', () => {
    const data = eventsPageFixture();
    const run = vi.fn();
    const full = collateralSetupModel(face(), data, FULL_LARGE, run);
    expect(full.title).toBe('Print kit for Spring Apprentice Showcase and Benefit');
    expect(full.message).toBe('Dec 1 · Harbor Civic Arts · EIN 95-0000000');
    expect(full.steps).toHaveLength(5);
    expect(full.steps?.[0]).toEqual({ label: 'Organization letterhead on file', done: true });
    full.start.run();
    expect(run).toHaveBeenCalledTimes(1);

    const summary = collateralSetupModel(face(), data, SUMMARY_LARGE, run);
    expect(summary.title).toBe('Event print kit');
    expect(summary.message).toBe('4 print pieces ready. Totals only.');
    expect(summary.message).not.toContain('Harbor Civic Arts');
    expect(summary.message).not.toContain('95-0000000');
    expect(summary.title).not.toContain('Spring Apprentice Showcase');

    const empty = collateralSetupModel(face({ events: [] }), data, FULL_LARGE, run);
    expect(empty.title).toBe('Event print kit');
    expect(empty.message).toBe(COLLATERAL_EMPTY);
  });
});
