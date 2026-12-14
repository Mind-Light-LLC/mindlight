import { describe, expect, it } from 'vitest';
import {
  MEDIA_SHELVES,
  groupMediaByShelf,
  mediaShelfSpec,
  shelfForDoor,
  type MediaItem,
} from './mediaLibrary';
import { isPublicMediaDoor } from './workspaceLibraryUpload';

describe('shelfForDoor', () => {
  it('shelves an existing photo by the door it already came through', () => {
    // This is what makes the library populated on the day it ships instead of
    // starting empty: every upload in the product has carried its door since
    // the shared contract landed, so nobody has to re-file a year of work.
    expect(shelfForDoor('team_photo')).toBe('team');
    expect(shelfForDoor('program_cover')).toBe('programs');
    expect(shelfForDoor('event_header')).toBe('events');
    expect(shelfForDoor('event_asset')).toBe('events');
    expect(shelfForDoor('admin_media')).toBe('admin');
  });

  it('shelves a guest capture on Admin as a DECISION, not as the fallback', () => {
    // The two look identical from the outside and mean different things: the
    // fallback below says "we have not decided", this says a guest sends what
    // they saw and a member decides what it was of. Pinned separately so a
    // future change to the fallback cannot silently re-home guest uploads.
    expect(shelfForDoor('guest_capture')).toBe('admin');
  });

  it('keeps the guest door out of the public buckets', () => {
    // An anonymous caller must not be able to put bytes at an anonymously
    // fetchable URL. This is the assertion that would fail if somebody added
    // `guest_capture` to PUBLIC_DOOR_BUCKETS for the convenience of it.
    expect(isPublicMediaDoor('guest_capture')).toBe(false);
  });

  it('shelves an unmapped door under Admin rather than dropping it', () => {
    // A photo uploaded through a door this map has not learned about is still
    // the organization's photo. Dropping it would make the library quietly
    // incomplete, which is worse than a crowded Admin shelf.
    expect(shelfForDoor('phil_chat')).toBe('admin');
    expect(shelfForDoor('files_panel')).toBe('admin');
    expect(shelfForDoor(null)).toBe('admin');
    expect(shelfForDoor('')).toBe('admin');
  });
});

describe('the shelves', () => {
  it('accepts film on exactly the shelf whose bucket accepts film', () => {
    // Not a taxonomy choice: `nonprofit-public-media` allows four image mime
    // types and nothing else, and the private assets bucket allows video/mp4
    // and video/quicktime. A shelf claiming otherwise would fail deep in
    // storage with an error no editor could act on.
    for (const shelf of MEDIA_SHELVES) {
      expect(shelf.acceptsVideo).toBe(!isPublicMediaDoor(shelf.door));
    }
    expect(MEDIA_SHELVES.filter((s) => s.acceptsVideo).map((s) => s.id)).toEqual(['admin']);
  });

  it('marks a shelf publicly usable exactly when its door writes a public bucket', () => {
    for (const shelf of MEDIA_SHELVES) {
      expect(shelf.publiclyUsable).toBe(isPublicMediaDoor(shelf.door));
    }
  });

  it('resolves every shelf id to its own spec', () => {
    for (const shelf of MEDIA_SHELVES) {
      expect(mediaShelfSpec(shelf.id).id).toBe(shelf.id);
    }
  });
});

describe('groupMediaByShelf', () => {
  const item = (id: string, shelf: MediaItem['shelf']): MediaItem => ({
    id,
    title: id,
    shelf,
    url: null,
    storedUrl: null,
    publiclyUsable: false,
    kind: 'image',
    mimeType: 'image/png',
    sizeBytes: null,
    door: null,
    recordId: null,
    createdAt: null,
  });

  it('gives every shelf a list, including the empty ones', () => {
    const grouped = groupMediaByShelf([item('a', 'team')]);
    expect(Object.keys(grouped).sort()).toEqual(['admin', 'events', 'programs', 'team']);
    expect(grouped.programs).toEqual([]);
  });

  it('keeps the incoming order inside a shelf', () => {
    const grouped = groupMediaByShelf([
      item('newest', 'admin'),
      item('older', 'admin'),
      item('oldest', 'admin'),
    ]);
    expect(grouped.admin.map((i) => i.id)).toEqual(['newest', 'older', 'oldest']);
  });
});
