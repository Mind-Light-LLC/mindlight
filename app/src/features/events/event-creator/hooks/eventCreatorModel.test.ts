import { describe, expect, it } from 'vitest';
import { EMPTY_EVENT_DATA, buildEventSubmitPayload } from './eventCreatorModel';

/**
 * The base64 cover guard, proven by behaviour and co-located with the function
 * that holds it.
 *
 * This lived in `src/api/domains/uploadDoors.test.ts` as
 * `expect(code).toContain("startsWith('data:')")` against
 * `useEventCreatorLogic.ts`. On 2026-08-25 it went red in the release gate and
 * blocked a production land while the guard was entirely intact: a refactor had
 * extracted the submit payload out of the hook (330 lines to 199) into this
 * pure builder and carried the guard with it, which is exactly the split the
 * modularity gate asks for. A source assertion cannot tell a move from a
 * deletion, so it failed on a change that was strictly an improvement.
 *
 * Two things had to move together. The property is proven HERE, where the
 * function is, so it survives any refactor that keeps the behaviour and fails
 * any that does not. And `uploadDoors.test.ts` keeps the other half, that the
 * hook actually calls this builder, which is the part a pure-function test
 * cannot see and the part that file uniquely exists to police.
 *
 * It lives here rather than in the api-domain test for a second reason: the
 * repo forbids deep imports from `@features`, and widening the events barrel to
 * export a submit-payload helper just so a test could reach it would enlarge a
 * feature's public API to serve a test rather than a caller.
 */
describe('buildEventSubmitPayload, cover image', () => {
  const build = (header_image_url: string | null) =>
    buildEventSubmitPayload({
      eventData: { ...EMPTY_EVENT_DATA, title: 'Gala', header_image_url },
      kindId: null,
      ticketTypes: [],
      activeFeatures: [],
    });

  it('nulls a data: URL so it is never persisted', () => {
    // A failed upload used to leave the entire base64 image inline in the
    // nonprofit_events row, because the FileReader result was written straight
    // onto header_image_url before the upload was even attempted.
    expect(build('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==').header_image_url).toBeNull();
  });

  it('nulls a data: URL of any mime type, not only png', () => {
    expect(build('data:image/jpeg;base64,/9j/4AAQSkZJRg==').header_image_url).toBeNull();
    expect(build('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=').header_image_url).toBeNull();
  });

  it('keeps a real uploaded url, because that is what the field is for', () => {
    // The guard must not be a blanket clear.
    const url = 'https://example.supabase.co/storage/v1/object/sign/nonprofit-assets/cover.png';
    expect(build(url).header_image_url).toBe(url);
  });

  it('leaves an empty cover empty rather than inventing one', () => {
    expect(build('').header_image_url).toBe('');
    expect(build(null).header_image_url).toBeNull();
  });
});
