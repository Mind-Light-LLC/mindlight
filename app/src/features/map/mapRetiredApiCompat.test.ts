import { describe, expect, it } from 'vitest';
import {
  MEDIA_SHELVES,
  addOrgFilmLink,
  groupMediaByShelf,
  listOrgFilms,
  listOrgMedia,
  mediaShelfSpec,
  removeOrgFilm,
  updateOrgFilm,
  type MediaItem,
  type MediaShelf,
  type MediaShelfSpec,
  type NonprofitLocationInput,
  type NonprofitLocationRow,
  type NonprofitLocationType,
  type OrgFilm,
} from '@api';

describe('retired DiscoveryMapWorkspaceView @api compat', () => {
  it('keeps retired map media, film, and location API exports reachable', () => {
    const locationType: NonprofitLocationType | null = null;
    const locationInput: NonprofitLocationInput | null = null;
    const locationRow: NonprofitLocationRow | null = null;
    const mediaItem: MediaItem | null = null;
    const mediaShelf: MediaShelf | null = null;
    const shelfSpec: MediaShelfSpec | null = null;
    const orgFilm: OrgFilm | null = null;

    expect([
      locationType,
      locationInput,
      locationRow,
      mediaItem,
      mediaShelf,
      shelfSpec,
      orgFilm,
    ]).toEqual([null, null, null, null, null, null, null]);

    expect(MEDIA_SHELVES.length).toBeGreaterThan(0);
    expect(typeof groupMediaByShelf).toBe('function');
    expect(typeof listOrgMedia).toBe('function');
    expect(typeof mediaShelfSpec).toBe('function');
    expect(typeof addOrgFilmLink).toBe('function');
    expect(typeof listOrgFilms).toBe('function');
    expect(typeof removeOrgFilm).toBe('function');
    expect(typeof updateOrgFilm).toBe('function');
  });
});
