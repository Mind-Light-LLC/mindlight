import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Image upload surfaces do not build their own storage paths.
 *
 * THE DEFECT THIS REPLACES. The storage policy resolves the owning nonprofit
 * from the FIRST path segment:
 *
 *   storage_object_nonprofit_id(name) =
 *     CASE WHEN foldername(name)[1] = 'chat-assets' THEN [2] ELSE [1] END
 *
 * so any path leading with a literal folder handed the policy that string
 * instead of an org id, and every insert was refused with "new row violates
 * row-level security policy". It shipped that way three times: program covers
 * (`program-covers/...`), event headers (`event-headers/...`) and the event
 * gallery (`event-assets/...`). The first was invisible because its only
 * uploader was mounted nowhere; the other two were live, and prod carried zero
 * event covers and zero gallery photos for the entire life of the feature.
 *
 * WHY THIS TEST CHANGED SHAPE (2026-08-17). It used to read each file's
 * hand-built path and assert the first segment was `${nonprofitId}`. That
 * guarded the symptom. These surfaces now go through `uploadWorkspaceFile`,
 * which owns the path and the bucket, so a wrong first segment is no longer
 * expressible at a call site: there is no path here to get wrong. The test
 * asserts THAT instead, which is the property that actually prevents a fourth
 * occurrence. It reads source rather than mocking, because the defect was a
 * string and a mock would have been written to match whatever the string was.
 *
 * Any new image upload surface belongs on this list.
 *
 * WHY THIS TEST CHANGED SHAPE AGAIN (2026-09-02). It read the source text of
 * each surface, so it broke the moment a surface kept the property but moved
 * the call. `AppearanceSection.tsx` delegated its upload to a sibling module,
 * `backgroundImage.ts`, which calls `uploadWorkspaceFile` with
 * `source: 'profile_background'`. The contract was intact and the test was red,
 * on `release`, blocking every cell's land including ones nowhere near this
 * code. A test that fails when correct code moves teaches people to edit the
 * test, which is how the guard would eventually be deleted for the wrong
 * reason.
 *
 * So a surface may now name the module it delegates uploads to. The split is
 * deliberate and is not a loosening:
 *
 *   - the POSITIVE properties (goes through the one door, names that door) are
 *     asserted where the upload actually happens, surface or delegate;
 *   - the NEGATIVE properties (no hand-built storage path, no raw uploader) are
 *     asserted on BOTH files, because either one could reintroduce the defect.
 *
 * A surface with no delegate is unchanged: every assertion lands on it.
 */
/**
 * Concrete surfaces: each names the one door its own images go through.
 *
 * `delegate` is the module that performs the upload when the surface hands it
 * off. Add one only when the call genuinely lives there; pointing it at a file
 * that does not upload would move the assertion off the real code path.
 */
const SOURCES: { surface: string; delegate?: string }[] = [
  { surface: 'src/features/programs/blueprint/ProgramCoverField.tsx' },
  { surface: 'src/features/events/EventsView.tsx' },
  { surface: 'src/features/dashboard/NonprofitDashboardV2.tsx' },
];

/**
 * The generic control. Its door arrives as a required prop from whichever
 * surface mounts it, so it names no door of its own; everything else applies.
 */
const GENERIC = 'src/features/files/components/ImageField.tsx';

describe('image upload surfaces delegate the storage path to the contract', () => {
  for (const { surface, delegate } of SOURCES) {
    const surfaceSource = readFileSync(surface, 'utf8');
    // Where the upload actually happens: the delegate when there is one.
    const uploader = delegate ?? surface;
    const uploaderSource = delegate ? readFileSync(delegate, 'utf8') : surfaceSource;
    // Both files must stay clean of the defect, whichever one uploads.
    const guarded: [string, string][] = delegate
      ? [
          [surface, surfaceSource],
          [delegate, uploaderSource],
        ]
      : [[surface, surfaceSource]];

    it(`${uploader} routes through uploadWorkspaceFile`, () => {
      expect(uploaderSource).toContain('uploadWorkspaceFile');
    });

    it(`${uploader} declares a door`, () => {
      // The door is what selects the bucket (public media vs private assets).
      // A call without one is a type error, but assert it here too so the
      // reason is stated where the rule lives.
      expect(uploaderSource).toMatch(/source:\s*'[a-z_]+'/);
    });

    if (delegate) {
      it(`${surface} delegates its upload rather than keeping a second path`, () => {
        // The surface must actually reach the delegate. Without this, a
        // delegate entry could point anywhere and the positive assertions
        // above would be measuring an unrelated file.
        const moduleName = delegate
          .split('/')
          .pop()!
          .replace(/\.tsx?$/, '');
        expect(surfaceSource).toMatch(new RegExp(`from '\\.{1,2}/${moduleName}'`));
      });
    }

    for (const [file, source] of guarded) {
      it(`${file} builds no storage path of its own`, () => {
        const handBuilt = [...source.matchAll(/const (?:path|fileName|filePath) = `([^`]+)`/g)].map(
          (match) => match[1],
        );
        expect(handBuilt).toEqual([]);
      });

      it(`${file} does not call a raw storage uploader`, () => {
        // `uploadAsset` / `storageApi.upload` bypass the contract's path, bucket
        // routing and library filing. `uploadWorkspaceFile` is the one door.
        expect(source).not.toMatch(/\buploadAsset\s*\(/);
        expect(source).not.toMatch(/storageApi\.upload\s*\(/);
      });
    }
  }
});

describe('the generic image control', () => {
  const source = readFileSync(GENERIC, 'utf8');

  it('routes through uploadWorkspaceFile', () => {
    expect(source).toContain('uploadWorkspaceFile');
  });

  it('takes the door as a required prop rather than choosing one', () => {
    expect(source).toMatch(/source:\s*UploadSource/);
  });

  it('builds no storage path and calls no raw uploader', () => {
    expect([...source.matchAll(/const (?:path|fileName|filePath) = `([^`]+)`/g)]).toEqual([]);
    expect(source).not.toMatch(/\buploadAsset\s*\(/);
    expect(source).not.toMatch(/storageApi\.upload\s*\(/);
  });

  it('asks the contract which doors are public rather than keeping a list', () => {
    // The picker must not carry its own idea of which doors render publicly:
    // that is exactly how the storage half and the UI half drifted apart.
    expect(source).toContain('isPublicMediaDoor');
  });
});
